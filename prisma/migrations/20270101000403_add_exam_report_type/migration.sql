-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ExamAnalysisReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "examName" TEXT NOT NULL,
    "studentName" TEXT,
    "classInfo" TEXT,
    "score" INTEGER,
    "fullScore" INTEGER,
    "sourceName" TEXT,
    "type" TEXT NOT NULL DEFAULT 'exam',
    "resultJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExamAnalysisReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ExamAnalysisReport" ("classInfo", "createdAt", "examName", "fullScore", "id", "resultJson", "score", "sourceName", "studentName", "updatedAt", "userId") SELECT "classInfo", "createdAt", "examName", "fullScore", "id", "resultJson", "score", "sourceName", "studentName", "updatedAt", "userId" FROM "ExamAnalysisReport";
DROP TABLE "ExamAnalysisReport";
ALTER TABLE "new_ExamAnalysisReport" RENAME TO "ExamAnalysisReport";
CREATE INDEX "ExamAnalysisReport_userId_createdAt_idx" ON "ExamAnalysisReport"("userId", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
