"use client";

import { useEffect, useRef, useState } from "react";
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
import { Trash2, FileSearch, Loader2 } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { filesToExamImages } from "@/lib/pdf-to-images";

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
    score: number | null;
    fullScore: number | null;
    sourceName: string | null;
    createdAt: string;
}

export default function ExamAnalysisPage() {
    const router = useRouter();
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [subjectId, setSubjectId] = useState("");
    const [sources, setSources] = useState<QuestionSourceItem[]>([]);
    const [sourceName, setSourceName] = useState("");
    const [studentName, setStudentName] = useState("");
    const [classInfo, setClassInfo] = useState("");
    const [examNameHint, setExamNameHint] = useState("");
    const [paperCount, setPaperCount] = useState(0);
    const [studentCount, setStudentCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState("");
    const [statusText, setStatusText] = useState("");
    const [reports, setReports] = useState<ReportSummary[]>([]);

    const paperFilesRef = useRef<File[]>([]);
    const studentFilesRef = useRef<File[]>([]);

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
            const data = await apiClient.get<{ reports: ReportSummary[] }>("/api/exam-analysis");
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
                setSourceName("");
            } catch (err) {
                console.error(err);
                setSources([]);
            }
        })();
    }, [subjectId]);

    const prepareFiles = async (files: FileList | null): Promise<File[]> => {
        if (!files) return [];
        const arr = Array.from(files);
        for (const f of arr) {
            if (!(f.type.startsWith("image/") || f.type === "application/pdf" || /\.pdf$/i.test(f.name))) {
                throw new Error(`不支持的文件类型：${f.name}（仅支持图片和 PDF）`);
            }
        }
        return arr;
    };

    const handleGenerate = async () => {
        setError("");
        if (paperFilesRef.current.length === 0) {
            setError("请先上传试卷文件（教师版，含答案解析）");
            return;
        }
        if (!subjectId) {
            setError("请选择错题本");
            return;
        }
        setAnalyzing(true);
        setStatusText("正在解析文件并上传...");
        try {
            const [paperImages, studentImages] = await Promise.all([
                filesToExamImages(paperFilesRef.current),
                filesToExamImages(studentFilesRef.current),
            ]);
            if (paperImages.length + studentImages.length > 40) {
                throw new Error("图片总数不能超过 40 张");
            }

            const form = new FormData();
            form.set("subjectId", subjectId);
            if (sourceName) form.set("sourceName", sourceName);
            if (studentName) form.set("studentName", studentName);
            if (classInfo) form.set("classInfo", classInfo);
            if (examNameHint) form.set("examNameHint", examNameHint);
            paperImages.forEach((img) => {
                const bin = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0));
                form.append("paperImages", new Blob([bin], { type: img.mimeType }), "paper.jpg");
            });
            studentImages.forEach((img) => {
                const bin = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0));
                form.append("studentImages", new Blob([bin], { type: img.mimeType }), "student.jpg");
            });

            setStatusText(`AI 分析中（试卷 ${paperImages.length} 页，学生作答 ${studentImages.length} 页），约需 1-5 分钟，请勿关闭页面...`);
            const data = await apiClient.upload<{ id: string }>("/api/exam-analysis", form);
            router.push(`/exam-analysis/${data.id}`);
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
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">数学试卷分析助手</h1>
                        <p className="text-muted-foreground text-sm sm:text-base">
                            上传教师版试卷与答题情况，AI 生成个人试卷分析报告（整体情况、知识与素养、失分分析、学习建议）
                        </p>
                    </div>
                </div>

                {error && <div className="text-destructive text-sm whitespace-pre-wrap">{error}</div>}

                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">分析设置</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label>错题本</Label>
                                <Select value={subjectId} onValueChange={setSubjectId}>
                                    <SelectTrigger className="w-full">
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
                                <Label>题目来源（用于从错题本匹配错题，可选）</Label>
                                <Select value={sourceName || "__none"} onValueChange={(v) => setSourceName(v === "__none" ? "" : v)}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="不匹配错题本" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none">不匹配错题本</SelectItem>
                                        {sources.map((s) => (
                                            <SelectItem key={s.id} value={s.name}>
                                                {s.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>学生姓名</Label>
                                <Input value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="（可空）" />
                            </div>
                            <div className="space-y-2">
                                <Label>班级 / 学号</Label>
                                <Input value={classInfo} onChange={(e) => setClassInfo(e.target.value)} placeholder="如：高二17班 · 学号18" />
                            </div>
                            <div className="space-y-2 sm:col-span-2">
                                <Label>试卷名称提示（可选，AI 也会从试卷标题自动提取）</Label>
                                <Input value={examNameHint} onChange={(e) => setExamNameHint(e.target.value)} placeholder="如：人大附中高二上学期数学统练4" />
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label className="after:content-['*'] after:text-destructive">试卷文件（教师版，含答案解析）</Label>
                                <Input
                                    type="file"
                                    multiple
                                    accept="image/*,application/pdf"
                                    disabled={analyzing}
                                    onChange={async (e) => {
                                        try {
                                            paperFilesRef.current = await prepareFiles(e.target.files);
                                            setPaperCount(paperFilesRef.current.length);
                                            setError("");
                                        } catch (err) {
                                            setError(err instanceof Error ? err.message : String(err));
                                        }
                                    }}
                                />
                                <p className="text-xs text-muted-foreground">支持多张图片或 PDF（自动逐页转换），当前 {paperCount} 个文件</p>
                            </div>
                            <div className="space-y-2">
                                <Label>学生答题情况（可选）</Label>
                                <Input
                                    type="file"
                                    multiple
                                    accept="image/*,application/pdf"
                                    disabled={analyzing}
                                    onChange={async (e) => {
                                        try {
                                            studentFilesRef.current = await prepareFiles(e.target.files);
                                            setStudentCount(studentFilesRef.current.length);
                                            setError("");
                                        } catch (err) {
                                            setError(err instanceof Error ? err.message : String(err));
                                        }
                                    }}
                                />
                                <p className="text-xs text-muted-foreground">
                                    不上传时将依据上方题目来源从错题本匹配错题，当前 {studentCount} 个文件
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <Button onClick={handleGenerate} disabled={analyzing || paperCount === 0} className="min-w-40">
                                {analyzing ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        分析中...
                                    </>
                                ) : (
                                    <>
                                        <FileSearch className="mr-2 h-4 w-4" />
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
                                        <Link href={`/exam-analysis/${r.id}`} className="flex-1 min-w-0 hover:underline">
                                            <p className="font-medium truncate">{r.examName}</p>
                                            <p className="text-sm text-muted-foreground truncate">
                                                {r.studentName ? `${r.studentName} · ` : ""}
                                                {r.score !== null && r.fullScore ? `${r.score}/${r.fullScore} 分 · ` : ""}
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
