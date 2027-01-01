"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BackButton } from "@/components/ui/back-button";
import { Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamReportView, type ExamReportViewData, type ReportRowLite } from "@/components/exam-analysis/exam-report-view";

interface ReportRow extends ReportRowLite {
    id: string;
    examName: string;
    studentName: string | null;
    classInfo: string | null;
    resultJson: string;
    createdAt: string;
}

export default function WrongQuestionAnalysisReportPage() {
    const params = useParams();
    const [data, setData] = useState<ExamReportViewData | null>(null);
    const [row, setRow] = useState<ReportRow | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        (async () => {
            try {
                const res = await apiClient.get<{ report: ReportRow }>(
                    `/api/exam-analysis/${params.id}`
                );
                setRow(res.report);
                setData(JSON.parse(res.report.resultJson) as ExamReportViewData);
            } catch (err) {
                console.error(err);
                setError("加载报告失败，请稍后重试");
            } finally {
                setLoading(false);
            }
        })();
    }, [params.id]);

    if (loading) {
        return (
            <main className="min-h-screen p-4 md:p-8 bg-background">
                <div className="max-w-5xl mx-auto flex items-center justify-center min-h-[300px]">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            </main>
        );
    }

    if (error || !data) {
        return (
            <main className="min-h-screen p-4 md:p-8 bg-background">
                <div className="max-w-5xl mx-auto space-y-4">
                    <BackButton fallbackUrl="/wrong-question-analysis" />
                    <p className="text-destructive">{error || "报告数据无效"}</p>
                </div>
            </main>
        );
    }

    return <ExamReportView data={data} row={row} backUrl="/wrong-question-analysis" />;
}
