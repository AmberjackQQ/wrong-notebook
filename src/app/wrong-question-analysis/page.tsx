"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, ClipboardList, Loader2, Check } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";

interface Notebook {
    id: string;
    name: string;
    type?: string;
}

interface QuestionSourceItem {
    id: string;
    name: string;
}

interface ReportSummary {
    id: string;
    examName: string;
    studentName: string | null;
    sourceName: string | null;
    createdAt: string;
}

export default function WrongQuestionAnalysisPage() {
    const router = useRouter();
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [subjectId, setSubjectId] = useState("");
    const [sources, setSources] = useState<QuestionSourceItem[]>([]);
    const [selectedSources, setSelectedSources] = useState<string[]>([]);
    const [studentName, setStudentName] = useState("");
    const [classInfo, setClassInfo] = useState("");
    const [loading, setLoading] = useState(true);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState("");
    const [statusText, setStatusText] = useState("");
    const [reports, setReports] = useState<ReportSummary[]>([]);

    useEffect(() => {
        (async () => {
            try {
                const [all, user] = await Promise.all([
                    apiClient.get<Notebook[]>("/api/notebooks"),
                    apiClient.get<{ name: string | null }>("/api/user"),
                ]);
                const books = all.filter((n) => n.type !== "vocab");
                setNotebooks(books);
                if (books.length > 0) setSubjectId(books[0].id);
                if (user.name) setStudentName(user.name);
                await loadReports();
            } catch (err) {
                console.error(err);
                setError("加载数据失败，请稍后重试");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const loadReports = async () => {
        try {
            const data = await apiClient.get<{ reports: ReportSummary[] }>("/api/wrong-question-analysis");
            setReports(data.reports);
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        if (!subjectId) return;
        (async () => {
            try {
                const list = await apiClient.get<QuestionSourceItem[]>(
                    `/api/question-sources?subjectId=${encodeURIComponent(subjectId)}`
                );
                setSources(list);
                setSelectedSources([]);
            } catch (err) {
                console.error(err);
                setSources([]);
            }
        })();
    }, [subjectId]);

    const toggleSource = (name: string) => {
        setSelectedSources((prev) =>
            prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
        );
    };

    const handleGenerate = async () => {
        setError("");
        if (!subjectId) {
            setError("请选择错题本");
            return;
        }
        if (selectedSources.length === 0) {
            setError("请至少选择一个题目来源");
            return;
        }
        setAnalyzing(true);
        setStatusText(`正在检索 ${selectedSources.length} 个来源的错题...`);
        try {
            setStatusText("AI 分析中（含错题图片识别），约需 1-5 分钟，请勿关闭页面...");
            const data = await apiClient.post<{ id: string }>(
                "/api/wrong-question-analysis",
                {
                    subjectId,
                    sources: selectedSources,
                    studentName: studentName || undefined,
                    classInfo: classInfo || undefined,
                },
                { timeout: 600000 }
            );
            router.push(`/wrong-question-analysis/${data.id}`);
        } catch (err) {
            if (err instanceof ApiError) {
                const msg =
                    (err.data && typeof err.data === "object" && "error" in (err.data as Record<string, unknown>)
                        ? ((err.data as { error?: { message?: string } }).error?.message)
                        : (err.data as { message?: string })?.message) || err.message;
                setError(`分析失败：${msg}`);
            } else {
                setError(`分析失败：${err instanceof Error ? err.message : String(err)}`);
            }
            setAnalyzing(false);
            setStatusText("");
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("确定删除这份分析报告吗？")) return;
        try {
            await apiClient.delete(`/api/exam-analysis/${id}`);
            await loadReports();
        } catch (err) {
            console.error(err);
            alert("删除失败，请稍后重试");
        }
    };

    const fmtDate = (iso: string) => {
        try {
            return new Date(iso).toLocaleString("zh-CN", { hour12: false });
        } catch {
            return iso;
        }
    };

    if (loading) {
        return (
            <main className="min-h-screen p-4 md:p-8 bg-background">
                <div className="max-w-4xl mx-auto flex items-center justify-center min-h-[300px]">
                    <p className="text-muted-foreground">加载中...</p>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen p-4 md:p-8 bg-background">
            <div className="max-w-4xl mx-auto space-y-6">
                <div className="flex items-start gap-4">
                    <BackButton fallbackUrl="/upload" className="shrink-0" />
                    <div className="space-y-1">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">错题分析助手</h1>
                        <p className="text-muted-foreground text-sm sm:text-base">
                            选择题目来源，AI 综合分析错题本中的错题（含题目图片与学生作答），生成个人错因诊断报告
                        </p>
                    </div>
                </div>

                {error && <div className="text-destructive text-sm whitespace-pre-wrap">{error}</div>}

                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">分析设置</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <div className="space-y-2">
                            <Label>错题本</Label>
                            <Select value={subjectId} onValueChange={setSubjectId}>
                                <SelectTrigger className="w-full sm:w-72">
                                    <SelectValue placeholder="选择错题本" />
                                </SelectTrigger>
                                <SelectContent>
                                    {notebooks.map((n) => (
                                        <SelectItem key={n.id} value={n.id}>
                                            {n.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="after:content-['*'] after:text-destructive">
                                题目来源（可多选，将综合分析所选来源的全部错题）
                            </Label>
                            {sources.length === 0 ? (
                                <p className="text-sm text-muted-foreground">该错题本暂无题目来源</p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {sources.map((s) => {
                                        const active = selectedSources.includes(s.name);
                                        return (
                                            <button
                                                key={s.id}
                                                type="button"
                                                disabled={analyzing}
                                                onClick={() => toggleSource(s.name)}
                                                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                                                    active
                                                        ? "border-primary bg-primary text-primary-foreground"
                                                        : "bg-background hover:bg-muted"
                                                }`}
                                            >
                                                {active && <Check className="h-3.5 w-3.5" />}
                                                {s.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            {selectedSources.length > 0 && (
                                <p className="text-xs text-muted-foreground">已选 {selectedSources.length} 个来源</p>
                            )}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label>学生姓名</Label>
                                <Input value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="（可空）" />
                            </div>
                            <div className="space-y-2">
                                <Label>班级 / 学号</Label>
                                <Input value={classInfo} onChange={(e) => setClassInfo(e.target.value)} placeholder="如：高二17班 · 学号18" />
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <Button onClick={handleGenerate} disabled={analyzing || selectedSources.length === 0} className="min-w-40">
                                {analyzing ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        分析中...
                                    </>
                                ) : (
                                    <>
                                        <ClipboardList className="mr-2 h-4 w-4" />
                                        生成分析报告
                                    </>
                                )}
                            </Button>
                            {statusText && <p className="text-sm text-muted-foreground flex-1">{statusText}</p>}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">历史报告</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reports.length === 0 ? (
                            <p className="text-center py-8 text-muted-foreground">暂无分析报告</p>
                        ) : (
                            <div className="divide-y">
                                {reports.map((r) => (
                                    <div key={r.id} className="flex items-center gap-3 py-3">
                                        <Link href={`/wrong-question-analysis/${r.id}`} className="flex-1 min-w-0 hover:underline">
                                            <p className="font-medium truncate">{r.examName}</p>
                                            <p className="text-sm text-muted-foreground truncate">
                                                {r.studentName ? `${r.studentName} · ` : ""}
                                                {r.sourceName ? `${r.sourceName} · ` : ""}
                                                {fmtDate(r.createdAt)}
                                            </p>
                                        </Link>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="shrink-0 text-muted-foreground hover:text-destructive"
                                            onClick={() => handleDelete(r.id)}
                                            title="删除"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}
