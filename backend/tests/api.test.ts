import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, server } from '../src/index.js';
import { prisma } from '../src/config/prisma.js';
import { cacheService } from '../src/services/cache.service.js';
import { getJwtSecret, getJwtRefreshSecret } from '../src/config/env.js';

describe('DevFlow Core API, Security & Multi-Tenant Business Logic', () => {
  const suffix = Date.now();
  const pendingEmail = `test-pending-${suffix}@gmail.com`;
  const devEmail = `test-dev-${suffix}@gmail.com`;
  const managerEmail = `test-mgr-${suffix}@gmail.com`;
  const outsiderEmail = `test-outsider-${suffix}@gmail.com`;
  const testPass = 'TestPass@123';

  let pendingUserId = '';
  let devUserId = '';
  let devAccessToken = '';
  let devRefreshToken = '';
  let managerUserId = '';
  let managerAccessToken = '';
  let outsiderUserId = '';
  let outsiderAccessToken = '';
  let devTeamId = '';
  let devProjectId = '';
  let overdueTaskId = '';

  beforeAll(async () => {
    // Warm up Neon serverless PostgreSQL connection before running tests
    await prisma.$connect();
  }, 20000);

  afterAll(async () => {
    const testEmails = [pendingEmail, devEmail, managerEmail, outsiderEmail];
    const users = await prisma.user.findMany({
      where: { email: { in: testEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.comment.deleteMany({ where: { authorId: { in: userIds } } });
      await prisma.task.deleteMany({ where: { creatorId: { in: userIds } } });
      await prisma.project.deleteMany({ where: { ownerId: { in: userIds } } });
      await prisma.team.deleteMany({ where: { ownerId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
    if (server.listening) {
      server.close();
    }
  });

  it('GET /health returns 200 with database and cache readiness status', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toEqual('healthy');
    expect(res.body.database).toEqual('connected');
    expect(res.body).toHaveProperty('cache');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body.version).toEqual('1.0.0');
  });

  it('GET /api/v1/projects without auth returns 401 Unauthorized', async () => {
    const res = await request(app).get('/api/v1/projects');
    expect(res.statusCode).toEqual(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toMatch(/Authentication token missing/i);
  });

  it('POST /api/v1/auth/login with invalid payload returns 400 Bad Request', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'invalid-email-format',
      password: '',
    });
    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toHaveProperty('details');
  });

  it('Registration always assigns DEVELOPER, starts PENDING, and does not issue session tokens', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: pendingEmail,
      password: testPass,
      fullName: 'Test Pending User',
      role: 'ADMIN',
    });
    expect(res.statusCode).toEqual(201);
    expect(res.body.data.user.role).toEqual('DEVELOPER');
    expect(res.body.data.user.status).toEqual('PENDING');
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.body.data.refreshToken).toBeUndefined();
    pendingUserId = res.body.data.user.id;
  });

  it('Pending user cannot access protected endpoints (403) or refresh a token (403)', async () => {
    const pendingJwt = jwt.sign(
      { id: pendingUserId, email: pendingEmail, role: 'DEVELOPER' },
      getJwtSecret(),
      { expiresIn: '1h' }
    );
    const res = await request(app)
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${pendingJwt}`);
    expect(res.statusCode).toEqual(403);

    // Even if a refresh token existed for a pending user, refresh() must reject with 403
    const crypto = await import('crypto');
    const rawRefresh = jwt.sign(
      { id: pendingUserId, email: pendingEmail },
      getJwtRefreshSecret(),
      { expiresIn: '1d' }
    );
    const hashed = crypto.createHash('sha256').update(rawRefresh).digest('hex');
    await prisma.refreshToken.create({
      data: {
        token: hashed,
        userId: pendingUserId,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rawRefresh });
    expect(refreshRes.statusCode).toEqual(403);
  });

  it('Login rejects invalid credentials (401) and succeeds for approved user', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: devEmail,
      password: testPass,
      fullName: 'Test Approved Dev',
    });
    devUserId = regRes.body.data.user.id;
    await prisma.user.update({ where: { id: devUserId }, data: { status: 'APPROVED' } });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: devEmail,
      password: 'WrongPassword@1',
    });
    expect(badLogin.statusCode).toEqual(401);

    const goodLogin = await request(app).post('/api/v1/auth/login').send({
      email: devEmail,
      password: testPass,
    });
    expect(goodLogin.statusCode).toEqual(200);
    expect(goodLogin.body.data.accessToken).toBeTruthy();
    expect(goodLogin.body.data.refreshToken).toBeTruthy();
    devAccessToken = goodLogin.body.data.accessToken;
    devRefreshToken = goodLogin.body.data.refreshToken;
  });

  it('RBAC: DEVELOPER cannot access /api/auth/pending, /api/auth/approved, or /api/auth/approve/:id (403)', async () => {
    const pendingRes = await request(app)
      .get('/api/auth/pending')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(pendingRes.statusCode).toEqual(403);

    const approvedRes = await request(app)
      .get('/api/auth/approved')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(approvedRes.statusCode).toEqual(403);

    const approveRes = await request(app)
      .patch(`/api/auth/approve/${pendingUserId}`)
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(approveRes.statusCode).toEqual(403);
  });

  it('Refresh token rotation works and reusing an old refresh token fails (401)', async () => {
    const firstRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: devRefreshToken });
    expect(firstRefresh.statusCode).toEqual(200);
    expect(firstRefresh.body.data.accessToken).toBeTruthy();

    const reuseOld = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: devRefreshToken });
    expect(reuseOld.statusCode).toEqual(401);

    // Re-login to get a fresh valid session for subsequent tests
    const reLogin = await request(app).post('/api/v1/auth/login').send({
      email: devEmail,
      password: testPass,
    });
    devAccessToken = reLogin.body.data.accessToken;
    devRefreshToken = reLogin.body.data.refreshToken;
  });

  it('REJECTED user cannot refresh a token (403) and tokens are revoked', async () => {
    const regOut = await request(app).post('/api/v1/auth/register').send({
      email: outsiderEmail,
      password: testPass,
      fullName: 'Test Outsider',
    });
    outsiderUserId = regOut.body.data.user.id;
    await prisma.user.update({ where: { id: outsiderUserId }, data: { status: 'APPROVED' } });
    const outLogin = await request(app).post('/api/v1/auth/login').send({
      email: outsiderEmail,
      password: testPass,
    });
    outsiderAccessToken = outLogin.body.data.accessToken;
    const outRefreshToken = outLogin.body.data.refreshToken;

    await prisma.user.update({ where: { id: outsiderUserId }, data: { status: 'REJECTED' } });
    const rejectedRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: outRefreshToken });
    expect(rejectedRefresh.statusCode).toEqual(403);

    // Restore outsider as APPROVED (without adding to dev's workspace) for multi-tenant tests
    await prisma.user.update({ where: { id: outsiderUserId }, data: { status: 'APPROVED' } });
  }, 30000);

  it('Approved users are not automatically added to another user private workspace', async () => {
    const devTeams = await request(app)
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(devTeams.statusCode).toEqual(200);
    devTeamId = devTeams.body.data[0].id;

    const outTeams = await request(app)
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${outsiderAccessToken}`);
    expect(outTeams.statusCode).toEqual(200);
    expect(outTeams.body.data.some((t: any) => t.id === devTeamId)).toBe(false);
  });

  it('MANAGER cannot invite someone as ADMIN (403)', async () => {
    const mgrReg = await request(app).post('/api/v1/auth/register').send({
      email: managerEmail,
      password: testPass,
      fullName: 'Test Manager',
    });
    managerUserId = mgrReg.body.data.user.id;
    await prisma.user.update({ where: { id: managerUserId }, data: { status: 'APPROVED' } });
    await prisma.teamMember.create({
      data: { teamId: devTeamId, userId: managerUserId, role: 'MANAGER' },
    });
    const mgrLogin = await request(app).post('/api/v1/auth/login').send({
      email: managerEmail,
      password: testPass,
    });
    managerAccessToken = mgrLogin.body.data.accessToken;

    const escalateRes = await request(app)
      .post(`/api/v1/teams/${devTeamId}/invite`)
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ email: outsiderEmail, role: 'ADMIN' });
    expect(escalateRes.statusCode).toEqual(403);
  }, 30000);

  it('Task creation requires projectId (400), blocks external assignees (400), preserves overdue tasks, and isolates projects', async () => {
    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ name: 'Isolated Test Project', key: 'ITP', teamId: devTeamId });
    expect(projRes.statusCode).toEqual(201);
    devProjectId = projRes.body.data.id;

    // Missing projectId returns 400
    const missingProjTask = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ title: 'No Project Task' });
    expect(missingProjTask.statusCode).toEqual(400);

    // Overdue task is created by Manager and preserved
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    const taskRes = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({
        title: 'Overdue Retention Task',
        projectId: devProjectId,
        taskType: 'FEATURE',
        dueDate: pastDate,
        assigneeId: devUserId,
      });
    expect(taskRes.statusCode).toEqual(201);
    overdueTaskId = taskRes.body.data.id;

    // Task cannot be assigned to a user outside its project team (PATCH /:id)
    const externalAssign = await request(app)
      .patch(`/api/tasks/${overdueTaskId}`)
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ assigneeId: outsiderUserId });
    expect(externalAssign.statusCode).toEqual(400);

    // Overdue task remains visible in GET /api/tasks/all
    const allTasks = await request(app)
      .get(`/api/tasks/all?projectId=${devProjectId}`)
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(allTasks.statusCode).toEqual(200);
    expect(allTasks.body.data.some((t: any) => t.id === overdueTaskId)).toBe(true);

    // Outsider blocked from project, status, and comments
    const outProj = await request(app)
      .get(`/api/v1/projects/${devProjectId}`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`);
    expect(outProj.statusCode).toEqual(404);

    const outStatus = await request(app)
      .patch(`/api/tasks/${overdueTaskId}/sync-status`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ status: 'COMPLETED' });
    expect(outStatus.statusCode).toEqual(403);

    const outComment = await request(app)
      .post(`/api/tasks/${overdueTaskId}/sync-comment`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ content: 'Unauthorized comment' });
    expect(outComment.statusCode).toEqual(403);
  }, 45000);

  it('Invitations reject PENDING and REJECTED accounts (400)', async () => {
    const invitePending = await request(app)
      .post(`/api/v1/teams/${devTeamId}/invite`)
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ email: pendingEmail, role: 'DEVELOPER' });
    expect(invitePending.statusCode).toEqual(400);
    expect(invitePending.body.error.message).toMatch(/approved/i);
  });

  it('Team-specific RBAC: global ADMIN with DEVELOPER team role cannot delete others tasks or move unassigned tasks', async () => {
    // Create an unassigned task as manager
    const unassignedRes = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ title: 'Unassigned Team RBAC Task', projectId: devProjectId, taskType: 'FEATURE' });
    expect(unassignedRes.statusCode).toEqual(201);
    const unassignedId = unassignedRes.body.data.id;

    // Make outsider globally ADMIN, but only DEVELOPER in devTeamId
    await prisma.user.update({ where: { id: outsiderUserId }, data: { role: 'ADMIN' } });
    await prisma.teamMember.create({
      data: { teamId: devTeamId, userId: outsiderUserId, role: 'DEVELOPER' },
    });
    const outAdminLogin = await request(app).post('/api/v1/auth/login').send({
      email: outsiderEmail,
      password: testPass,
    });
    const outGlobalAdminToken = outAdminLogin.body.data.accessToken;

    // Should be blocked (403) because team role is DEVELOPER
    const statusTry = await request(app)
      .patch(`/api/tasks/${unassignedId}/sync-status`)
      .set('Authorization', `Bearer ${outGlobalAdminToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(statusTry.statusCode).toEqual(403);

    const deleteTry = await request(app)
      .delete(`/api/tasks/${unassignedId}`)
      .set('Authorization', `Bearer ${outGlobalAdminToken}`);
    expect(deleteTry.statusCode).toEqual(403);

    // Clean up membership & restore outsider role so subsequent isolation tests remain valid
    await prisma.teamMember.delete({
      where: { teamId_userId: { teamId: devTeamId, userId: outsiderUserId } },
    });
    await prisma.user.update({ where: { id: outsiderUserId }, data: { role: 'DEVELOPER' } });
  }, 30000);

  it('Zod validation rejects invalid task status, invalid dueDate, and empty comments (400)', async () => {
    const badStatus = await request(app)
      .patch(`/api/tasks/${overdueTaskId}/sync-status`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ status: 'INVALID_STATUS' });
    expect(badStatus.statusCode).toEqual(400);

    const badDate = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ title: 'Bad Date Task', projectId: devProjectId, dueDate: 'not-a-date' });
    expect(badDate.statusCode).toEqual(400);

    const badComment = await request(app)
      .post(`/api/tasks/${overdueTaskId}/sync-comment`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ content: '   ' });
    expect(badComment.statusCode).toEqual(400);
  });

  it('Project creation enforces team-specific role policy (DEVELOPER 403, MANAGER 201)', async () => {
    // Manager can create a project in devTeamId
    const mgrProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ name: 'Manager Created Project', key: 'MCP', teamId: devTeamId });
    expect(mgrProj.statusCode).toEqual(201);

    // A team DEVELOPER cannot create a project in another team where they have DEVELOPER role
    await prisma.teamMember.create({
      data: { teamId: devTeamId, userId: outsiderUserId, role: 'DEVELOPER' },
    });
    const devProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ name: 'Dev Unauthorized Project', key: 'DUP', teamId: devTeamId });
    expect(devProj.statusCode).toEqual(403);

    await prisma.teamMember.delete({
      where: { teamId_userId: { teamId: devTeamId, userId: outsiderUserId } },
    });
  }, 30000);

  it('TaskType (BUG/SUBTASK) & parentTaskId persist and block self/circular/cross-project parents', async () => {
    const bugRes = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({
        title: 'Persisted Bug Task',
        projectId: devProjectId,
        taskType: 'BUG',
        priority: 'HIGH',
      });
    expect(bugRes.statusCode).toEqual(201);
    expect(bugRes.body.data.taskType).toEqual('BUG');
    const bugId = bugRes.body.data.id;

    const subRes = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({
        title: 'Persisted Subtask',
        projectId: devProjectId,
        taskType: 'SUBTASK',
        parentTaskId: bugId,
      });
    expect(subRes.statusCode).toEqual(201);
    expect(subRes.body.data.taskType).toEqual('SUBTASK');
    expect(subRes.body.data.parentTaskId).toEqual(bugId);
    expect(subRes.body.data.parentTask.id).toEqual(bugId);
    const subId = subRes.body.data.id;

    // Self-parent blocked (400)
    const selfParent = await request(app)
      .patch(`/api/tasks/${bugId}`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ parentTaskId: bugId });
    expect(selfParent.statusCode).toEqual(400);

    // Circular subtask relationship blocked (400): bugId -> subId -> bugId
    const circular = await request(app)
      .patch(`/api/tasks/${bugId}`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ parentTaskId: subId });
    expect(circular.statusCode).toEqual(400);

    // Cross-project parent blocked (400)
    const otherTeams = await request(app)
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${outsiderAccessToken}`);
    const outTeamId = otherTeams.body.data[0].id;
    await prisma.teamMember.update({
      where: { teamId_userId: { teamId: outTeamId, userId: outsiderUserId } },
      data: { role: 'ADMIN' },
    });
    const outProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ name: 'Outsider Project', key: 'OUTP', teamId: outTeamId });
    expect(outProj.statusCode).toEqual(201);
    const outTask = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ title: 'Outsider Task', projectId: outProj.body.data.id });

    const crossParent = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({
        title: 'Cross Project Subtask',
        projectId: devProjectId,
        taskType: 'SUBTASK',
        parentTaskId: outTask.body.data.id,
      });
    expect(crossParent.statusCode).toEqual(400);
  }, 45000);

  it('Task list validates query params and enforces bounded pagination (max 100)', async () => {
    const badStatus = await request(app)
      .get('/api/v1/tasks?status=BOGUS')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(badStatus.statusCode).toEqual(400);

    const overLimit = await request(app)
      .get('/api/v1/tasks?limit=500')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(overLimit.statusCode).toEqual(400);

    const validPaged = await request(app)
      .get(`/api/tasks/all?projectId=${devProjectId}&page=1&limit=2`)
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(validPaged.statusCode).toEqual(200);
    expect(validPaged.body.data.length).toBeLessThanOrEqual(2);
    expect(validPaged.body.pagination).toHaveProperty('limit', 2);
  });

  it('Personal workspace gives creator ADMIN membership while keeping global role DEVELOPER', async () => {
    const devTeams = await request(app)
      .get('/api/v1/teams')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(devTeams.statusCode).toEqual(200);
    expect(devTeams.body.data[0].currentUserRole).toEqual('ADMIN');

    // Can create a project in their own personal workspace, while still blocked from global ADMIN routes
    const ownProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({ name: 'Personal Workspace Proj', key: 'PWP', teamId: devTeams.body.data[0].id });
    expect(ownProj.statusCode).toEqual(201);

    const globalAdminRoute = await request(app)
      .get('/api/auth/approved')
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(globalAdminRoute.statusCode).toEqual(403);
  }, 30000);

  it('Developer task-creation restrictions & SUBTASK parent rules are enforced on backend', async () => {
    // Add outsider as DEVELOPER in devTeamId temporarily
    await prisma.teamMember.create({
      data: { teamId: devTeamId, userId: outsiderUserId, role: 'DEVELOPER' },
    });

    // DEVELOPER cannot create FEATURE task (403)
    const featureTry = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ title: 'Dev Feature Try', projectId: devProjectId, taskType: 'FEATURE' });
    expect(featureTry.statusCode).toEqual(403);

    // DEVELOPER cannot assign task to another member (403)
    const assignOtherTry = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({
        title: 'Dev Assign Other',
        projectId: devProjectId,
        taskType: 'BUG',
        assigneeId: devUserId,
      });
    expect(assignOtherTry.statusCode).toEqual(403);

    // SUBTASK without parentTaskId rejected (400)
    const missingParent = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ title: 'Orphan Subtask', projectId: devProjectId, taskType: 'SUBTASK' });
    expect(missingParent.statusCode).toEqual(400);

    // FEATURE/BUG with parentTaskId rejected (400)
    const bugWithParent = await request(app)
      .post('/api/tasks/sync-create')
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({
        title: 'Bug With Parent',
        projectId: devProjectId,
        taskType: 'BUG',
        parentTaskId: overdueTaskId,
      });
    expect(bugWithParent.statusCode).toEqual(400);

    await prisma.teamMember.delete({
      where: { teamId_userId: { teamId: devTeamId, userId: outsiderUserId } },
    });
  }, 30000);

  it('HttpOnly cookie refresh-token flow works without body refreshToken', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: devEmail,
      password: testPass,
    });
    expect(loginRes.statusCode).toEqual(200);
    const setCookieHeader = loginRes.headers['set-cookie'] as unknown as string[];
    expect(Array.isArray(setCookieHeader)).toBe(true);
    const refreshCookie = setCookieHeader.find((c) => c.startsWith('devflow_refresh_token='));
    expect(refreshCookie).toMatch(/HttpOnly/i);

    const cookieRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [refreshCookie!.split(';')[0]])
      .send({});
    expect(cookieRefresh.statusCode).toEqual(200);
    expect(cookieRefresh.body.data.accessToken).toBeTruthy();
  }, 30000);

  it('Project update & delete enforce team ADMIN/MANAGER permissions', async () => {
    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ name: 'Updatable Project', key: 'UPDP', teamId: devTeamId });
    const projId = projRes.body.data.id;

    // Add outsider as DEVELOPER in devTeamId
    await prisma.teamMember.create({
      data: { teamId: devTeamId, userId: outsiderUserId, role: 'DEVELOPER' },
    });

    const devUpdate = await request(app)
      .patch(`/api/v1/projects/${projId}`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({ name: 'Hijacked' });
    expect(devUpdate.statusCode).toEqual(403);

    const mgrUpdate = await request(app)
      .patch(`/api/v1/projects/${projId}`)
      .set('Authorization', `Bearer ${managerAccessToken}`)
      .send({ name: 'Updated Project Name' });
    expect(mgrUpdate.statusCode).toEqual(200);
    expect(mgrUpdate.body.data.name).toEqual('Updated Project Name');

    const devDelete = await request(app)
      .delete(`/api/v1/projects/${projId}`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`);
    expect(devDelete.statusCode).toEqual(403);

    const mgrDelete = await request(app)
      .delete(`/api/v1/projects/${projId}`)
      .set('Authorization', `Bearer ${managerAccessToken}`);
    expect(mgrDelete.statusCode).toEqual(200);

    await prisma.teamMember.delete({
      where: { teamId_userId: { teamId: devTeamId, userId: outsiderUserId } },
    });
  }, 30000);

  it('Attachment upload validates MIME/membership and supports authorized download', async () => {
    const unauthUpload = await request(app)
      .post(`/api/tasks/${overdueTaskId}/attachments`)
      .set('Authorization', `Bearer ${outsiderAccessToken}`)
      .send({
        filename: 'secret.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('hello').toString('base64'),
      });
    expect(unauthUpload.statusCode).toEqual(403);

    const badMime = await request(app)
      .post(`/api/tasks/${overdueTaskId}/attachments`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({
        filename: 'evil.exe',
        mimeType: 'application/x-msdownload',
        contentBase64: Buffer.from('mz').toString('base64'),
      });
    expect(badMime.statusCode).toEqual(400);

    const goodUpload = await request(app)
      .post(`/api/tasks/${overdueTaskId}/attachments`)
      .set('Authorization', `Bearer ${devAccessToken}`)
      .send({
        filename: 'notes.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('DevFlow attachment test').toString('base64'),
      });
    expect(goodUpload.statusCode).toEqual(201);
    const attId = goodUpload.body.data.id;

    const dlRes = await request(app)
      .get(`/api/tasks/${overdueTaskId}/attachments/${attId}/download`)
      .set('Authorization', `Bearer ${devAccessToken}`);
    expect(dlRes.statusCode).toEqual(200);
    expect(dlRes.text).toEqual('DevFlow attachment test');
  }, 30000);

  it('CacheService supports set, get, TTL expiry, and pattern invalidation', async () => {
    await cacheService.set('test:item:1', { ok: true }, 60);
    expect(await cacheService.get<{ ok: boolean }>('test:item:1')).toEqual({ ok: true });

    await cacheService.delByPattern('test:item:*');
    expect(await cacheService.get('test:item:1')).toBeNull();

    await cacheService.set('test:ttl', { ok: true }, 0);
    await new Promise((r) => setTimeout(r, 15));
    expect(await cacheService.get('test:ttl')).toBeNull();
  });

  it('Socket.IO rejects unauthenticated connections and blocks joining unauthorized project rooms', async () => {
    if (!server.listening) {
      await new Promise<void>((resolve) => server.listen(0, resolve));
    }
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Unauthenticated connection rejected
    const handshake = await request(baseUrl).get('/socket.io/?EIO=4&transport=polling');
    expect(handshake.statusCode).toEqual(200);
    const sid = handshake.text.match(/"sid":"([^"]+)"/)![1];

    const [pollRes] = await Promise.all([
      request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${sid}`),
      new Promise((r) => setTimeout(r, 30)).then(() =>
        request(baseUrl)
          .post(`/socket.io/?EIO=4&transport=polling&sid=${sid}`)
          .set('Content-Type', 'text/plain;charset=UTF-8')
          .send('40')
      ),
    ]);
    expect(pollRes.text).toMatch(/Authentication error/i);

    // 2. Authenticated outsider cannot join devProjectId room
    const authHandshake = await request(baseUrl).get('/socket.io/?EIO=4&transport=polling');
    const authSid = authHandshake.text.match(/"sid":"([^"]+)"/)![1];
    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${authSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send(`40${JSON.stringify({ token: outsiderAccessToken })}`);

    // Drain CONNECT ack and initial clients:online packet, then emit join:project
    const connectAck = await request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${authSid}`);
    expect(connectAck.text).toMatch(/^40/);

    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${authSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send(`42${JSON.stringify(['join:project', devProjectId])}`);

    let combined = '';
    for (let i = 0; i < 3; i++) {
      const p = await request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${authSid}`);
      combined += p.text;
      if (/Forbidden: you are not a member of this project/i.test(combined)) break;
    }
    expect(combined).toMatch(/Forbidden: you are not a member of this project/i);

    // Cleanly disconnect Socket.IO session
    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${authSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send('41');

    // 3. Normal DEVELOPER does NOT receive admin-only user:registered Socket.IO events
    const devHandshake = await request(baseUrl).get('/socket.io/?EIO=4&transport=polling');
    const devSid = devHandshake.text.match(/"sid":"([^"]+)"/)![1];
    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${devSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send(`40${JSON.stringify({ token: devAccessToken })}`);
    await request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${devSid}`);

    const { socketService } = await import('../src/sockets/socket.service.js');
    socketService.emitToAdmins('user:registered', { email: 'secret@example.com' });

    // Trigger a harmless echo via disconnect or timeout poll and verify no user:registered leaked
    const devPollPromise = request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${devSid}`);
    await new Promise((r) => setTimeout(r, 80));
    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${devSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send('41');
    const devPoll = await devPollPromise;
    expect(devPoll.text).not.toMatch(/user:registered|secret@example\.com/);

    // 4. Rejecting/deleting an active user immediately disconnects their Socket.IO session
    const tempEmail = `test-sock-del-${suffix}@gmail.com`;
    const tempReg = await request(app).post('/api/v1/auth/register').send({
      email: tempEmail,
      password: testPass,
      fullName: 'Socket Delete Target',
    });
    const tempId = tempReg.body.data.user.id;
    await prisma.user.update({ where: { id: tempId }, data: { status: 'APPROVED' } });
    const tempLogin = await request(app).post('/api/v1/auth/login').send({
      email: tempEmail,
      password: testPass,
    });
    const tempToken = tempLogin.body.data.accessToken;

    const tempHs = await request(baseUrl).get('/socket.io/?EIO=4&transport=polling');
    const tempSid = tempHs.text.match(/"sid":"([^"]+)"/)![1];
    await request(baseUrl)
      .post(`/socket.io/?EIO=4&transport=polling&sid=${tempSid}`)
      .set('Content-Type', 'text/plain;charset=UTF-8')
      .send(`40${JSON.stringify({ token: tempToken })}`);
    await request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${tempSid}`);

    // Disconnect via socketService.disconnectUser (called by rejectUser)
    socketService.disconnectUser(tempId);
    const afterDisconnect = await request(baseUrl).get(`/socket.io/?EIO=4&transport=polling&sid=${tempSid}`);
    expect(afterDisconnect.text).toMatch(/Session ID unknown|41|^1$/);

    await prisma.team.deleteMany({ where: { ownerId: tempId } });
    await prisma.user.deleteMany({ where: { id: tempId } });
  });
});
