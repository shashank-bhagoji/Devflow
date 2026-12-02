-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('FEATURE', 'BUG', 'SUBTASK');

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "taskType" "TaskType" NOT NULL DEFAULT 'FEATURE',
ADD COLUMN "parentTaskId" TEXT;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parentTaskId_fkey" FOREIGN KEY ("parentTaskId") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
