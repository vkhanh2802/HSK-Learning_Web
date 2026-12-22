-- Tài khoản nhiều người dùng: mọi tiến độ đang có thuộc về người dùng 1 (chủ web).
-- Viết tay thay cho bản Prisma sinh ra: chép dữ liệu ra bảng tạm, xoá bảng con trước bảng cha rồi tạo lại,
-- nên không mất liên kết Attempt.cardId (ON DELETE SET NULL) dù DB (Turso) có bật khoá ngoại hay không.
BEGIN;

CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT,
    "googleId" TEXT,
    "passwordHash" TEXT,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

CREATE TABLE "EmailToken" (
    "hash" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL
);
CREATE INDEX "EmailToken_email_idx" ON "EmailToken"("email");

CREATE TABLE "AuthEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuthEvent_kind_email_createdAt_idx" ON "AuthEvent"("kind", "email", "createdAt");
CREATE INDEX "AuthEvent_kind_ip_createdAt_idx" ON "AuthEvent"("kind", "ip", "createdAt");

INSERT INTO "User" ("id", "createdAt") VALUES (1, strftime('%Y-%m-%dT%H:%M:%S.000+00:00', 'now'));

CREATE TABLE "LessonDone" (
    "userId" INTEGER NOT NULL,
    "lessonId" INTEGER NOT NULL,
    "doneAt" DATETIME NOT NULL,

    PRIMARY KEY ("userId", "lessonId"),
    CONSTRAINT "LessonDone_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonDone_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "LessonDone" ("userId", "lessonId", "doneAt") SELECT 1, "id", "doneAt" FROM "Lesson" WHERE "doneAt" IS NOT NULL;
ALTER TABLE "Lesson" DROP COLUMN "doneAt";

CREATE TABLE "old_ReviewCard" AS SELECT * FROM "ReviewCard";
CREATE TABLE "old_Attempt" AS SELECT * FROM "Attempt";
CREATE TABLE "old_MockTest" AS SELECT * FROM "MockTest";
CREATE TABLE "old_MockResult" AS SELECT * FROM "MockResult";
CREATE TABLE "old_Setting" AS SELECT * FROM "Setting";
DROP TABLE "Attempt";
DROP TABLE "ReviewCard";
DROP TABLE "MockResult";
DROP TABLE "MockTest";
DROP TABLE "Setting";

CREATE TABLE "ReviewCard" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "itemType" TEXT NOT NULL,
    "itemId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "fsrs" TEXT NOT NULL,
    "due" DATETIME NOT NULL,
    "suspended" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ReviewCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ReviewCard_userId_due_idx" ON "ReviewCard"("userId", "due");
CREATE UNIQUE INDEX "ReviewCard_userId_itemType_itemId_mode_key" ON "ReviewCard"("userId", "itemType", "itemId", "mode");
INSERT INTO "ReviewCard" ("userId", "id", "itemType", "itemId", "mode", "fsrs", "due", "suspended") SELECT 1, "id", "itemType", "itemId", "mode", "fsrs", "due", "suspended" FROM "old_ReviewCard";
DROP TABLE "old_ReviewCard";

CREATE TABLE "Attempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "exerciseId" INTEGER,
    "cardId" INTEGER,
    "skill" TEXT NOT NULL,
    "correct" BOOLEAN NOT NULL,
    "rating" INTEGER,
    "response" TEXT,
    "durationMs" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Attempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Attempt_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "Exercise" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Attempt_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "ReviewCard" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "Attempt_userId_createdAt_idx" ON "Attempt"("userId", "createdAt");
INSERT INTO "Attempt" ("userId", "id", "exerciseId", "cardId", "skill", "correct", "rating", "response", "durationMs", "createdAt") SELECT 1, "id", "exerciseId", "cardId", "skill", "correct", "rating", "response", "durationMs", "createdAt" FROM "old_Attempt";
DROP TABLE "old_Attempt";

CREATE TABLE "MockTest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "levelId" INTEGER NOT NULL,
    "sections" TEXT NOT NULL,
    CONSTRAINT "MockTest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "MockTest_userId_idx" ON "MockTest"("userId");
INSERT INTO "MockTest" ("userId", "id", "levelId", "sections") SELECT 1, "id", "levelId", "sections" FROM "old_MockTest";
DROP TABLE "old_MockTest";

CREATE TABLE "MockResult" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mockTestId" INTEGER NOT NULL,
    "scores" TEXT NOT NULL,
    "answers" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MockResult_mockTestId_fkey" FOREIGN KEY ("mockTestId") REFERENCES "MockTest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "MockResult" ("id", "mockTestId", "scores", "answers", "createdAt") SELECT "id", "mockTestId", "scores", "answers", "createdAt" FROM "old_MockResult";
DROP TABLE "old_MockResult";

CREATE TABLE "Setting" (
    "userId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    PRIMARY KEY ("userId", "key"),
    CONSTRAINT "Setting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "Setting" ("userId", "key", "value") SELECT 1, "key", "value" FROM "old_Setting";
DROP TABLE "old_Setting";

COMMIT;
