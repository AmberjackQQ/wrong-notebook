-- CreateTable
CREATE TABLE "ExamAnalysisReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "examName" TEXT NOT NULL,
    "studentName" TEXT,
    "classInfo" TEXT,
    "score" INTEGER,
    "fullScore" INTEGER,
    "sourceName" TEXT,
    "resultJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExamAnalysisReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ExamAnalysisReport_userId_createdAt_idx" ON "ExamAnalysisReport"("userId", "createdAt");
