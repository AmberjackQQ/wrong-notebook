"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { apiClient } from "@/lib/api-client";
import { Notebook } from "@/types/api";

interface PrintStatsRow {
    source: string;
    notPrinted: number;
    printedOnce: number;
    printedTwiceOrMore: number;
}

export default function PrintStatsPage() {
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [subjectId, setSubjectId] = useState("");
    const [stats, setStats] = useState<PrintStatsRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [statsLoading, setStatsLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        (async () => {
            try {
                const all = await apiClient.get<Notebook[]>("/api/notebooks");
                // 词汇本没有题目来源概念，只列普通错题本
                const errorBooks = all.filter((n) => n.type !== "vocab");
                setNotebooks(errorBooks);
                if (errorBooks.length > 0) setSubjectId(errorBooks[0].id);
            } catch (err) {
                console.error("Failed to fetch notebooks:", err);
                setError("加载错题本列表失败，请稍后重试");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    useEffect(() => {
        if (!subjectId) return;
        (async () => {
            setStatsLoading(true);
            try {
                const data = await apiClient.get<{ stats: PrintStatsRow[] }>(
                    `/api/print-stats?subjectId=${encodeURIComponent(subjectId)}`
                );
                setStats(data.stats);
            } catch (err) {
                console.error("Failed to fetch print stats:", err);
                setError("加载统计数据失败，请稍后重试");
            } finally {
                setStatsLoading(false);
            }
        })();
    }, [subjectId]);

    if (loading) {
        return (
            <main className="min-h-screen p-4 md:p-8 bg-background">
                <div className="max-w-6xl mx-auto flex items-center justify-center min-h-[300px]">
                    <p className="text-muted-foreground">加载中...</p>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen p-4 md:p-8 bg-background">
            <div className="max-w-6xl mx-auto space-y-6">
                <div className="flex items-start gap-4">
                    <BackButton fallbackUrl="/upload" className="shrink-0" />
                    <div className="space-y-1">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">查看已打印题目</h1>
                        <p className="text-muted-foreground text-sm sm:text-base">
                            按题目来源统计各错题本的打印次数分布，点击来源可跳转到对应题目列表
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="text-destructive text-sm">{error}</div>
                )}

                {notebooks.length === 0 ? (
                    <div className="text-center py-16 text-muted-foreground">
                        暂无错题本，请先在「错题本」页面创建
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap gap-2">
                            {notebooks.map((n) => (
                                <Button
                                    key={n.id}
                                    variant={subjectId === n.id ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setSubjectId(n.id)}
                                >
                                    {n.name}
                                </Button>
                            ))}
                        </div>

                        {statsLoading ? (
                            <div className="text-center py-16 text-muted-foreground">加载统计数据中...</div>
                        ) : stats.length === 0 ? (
                            <div className="text-center py-16 text-muted-foreground">
                                该错题本暂无带题目来源的错题
                            </div>
                        ) : (
                            <div className="border rounded-lg">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>题目来源</TableHead>
                                            <TableHead className="text-right">未打印的题目数</TableHead>
                                            <TableHead className="text-right">已打印1次的题目数</TableHead>
                                            <TableHead className="text-right">已打印2次及以上的题目数</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {stats.map((row) => (
                                            <TableRow key={row.source}>
                                                <TableCell>
                                                    <Link
                                                        href={`/notebooks/${subjectId}?paperLevel=${encodeURIComponent(row.source)}`}
                                                        className="text-primary hover:underline"
                                                    >
                                                        {row.source}
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="text-right">{row.notPrinted}</TableCell>
                                                <TableCell className="text-right">{row.printedOnce}</TableCell>
                                                <TableCell className="text-right">{row.printedTwiceOrMore}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
