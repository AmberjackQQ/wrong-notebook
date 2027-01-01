"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Radar,
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    ResponsiveContainer,
} from "recharts";
import { Printer } from "lucide-react";
import { BackButton } from "@/components/ui/back-button";

/**
 * 试卷分析 / 错题分析共享报告渲染。
 * reportType === 'wrongQuestions' 时为错题模式：头部显示错题数（无分数块）、
 * 隐藏难度分账、失分条目按"涉及X题"计数、雷达标题切换为掌握度/短板语义。
 */
export interface ExamReportViewData {
    examName: string;
    studentName?: string;
    classInfo?: string;
    reportType?: string;
    score?: number;
    fullScore?: number;
    choiceScore?: string;
    nonChoiceScore?: string;
    totalQuestions?: number;
    overall: string;
    knowledgeModules: { name: string; scorePct: number }[];
    difficulty?: { level: string; got: number; total: number }[];
    literacy: { name: string; scorePct: number }[];
    literacyDetails?: { name: string; got: number; total: number }[];
    lossAnalysis: {
        totalLost: number;
        items: { title: string; lostPoints: number; questions?: string; problem?: string; improvement?: string }[];
    };
    suggestions: { title: string; practicePoint?: string; selfCheck?: string }[];
    examTips: string[];
}

export interface ReportRowLite {
    score: number | null;
    fullScore: number | null;
}

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <h2 className="text-lg font-bold border-l-4 border-primary pl-3 print:break-inside-avoid">{children}</h2>
);

const pct = (n: number) => `${Math.round(n)}%`;

export function ExamReportView({ data, row, backUrl }: { data: ExamReportViewData; row?: ReportRowLite | null; backUrl: string }) {
    const isWrongMode = data.reportType === "wrongQuestions";
    const score = data.score ?? row?.score ?? 0;
    const fullScore = data.fullScore ?? row?.fullScore ?? 100;
    const difficulty = data.difficulty ?? [];
    const literacyDetails = data.literacyDetails ?? [];
    const totalGot = difficulty.reduce((s, d) => s + (d.got || 0), 0);
    const questionCount = data.totalQuestions ?? data.lossAnalysis.totalLost;

    return (
        <main className="min-h-screen p-4 md:p-8 bg-background print:p-0">
            <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-start gap-4 print:hidden">
                    <BackButton fallbackUrl={backUrl} className="shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">{data.examName}</h1>
                        <p className="text-muted-foreground text-sm">
                            {data.studentName || "未署名"} {isWrongMode ? "错题分析报告" : "个人报告"}
                        </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => window.print()} className="shrink-0">
                        <Printer className="h-4 w-4 mr-1" />
                        打印 / 保存 PDF
                    </Button>
                </div>

                <Card className="print:border-0 print:shadow-none">
                    <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1">
                                <CardTitle className="text-xl">{data.examName}</CardTitle>
                                <p className="text-sm text-muted-foreground">
                                    {[
                                        data.studentName,
                                        data.classInfo,
                                    ].filter(Boolean).join(" · ") || "—"}
                                </p>
                            </div>
                            <div className="text-right space-y-1">
                                {isWrongMode ? (
                                    <>
                                        <p className="text-3xl font-bold">
                                            {questionCount}
                                            <span className="text-base font-normal text-muted-foreground"> 道错题</span>
                                        </p>
                                        <p className="text-sm text-muted-foreground">
                                            {data.knowledgeModules.length > 0 && `涉及 ${data.knowledgeModules.length} 个知识板块`}
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <p className="text-3xl font-bold">
                                            {score}
                                            <span className="text-base font-normal text-muted-foreground"> 分 / 满分 {fullScore}</span>
                                        </p>
                                        <p className="text-sm text-muted-foreground">
                                            {data.choiceScore && `选择 ${data.choiceScore}`}
                                            {data.choiceScore && data.nonChoiceScore && " · "}
                                            {data.nonChoiceScore && `非选 ${data.nonChoiceScore}`}
                                        </p>
                                    </>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-8">
                        {/* 整体情况 */}
                        <section className="space-y-3 print:break-inside-avoid">
                            <SectionTitle>整体情况</SectionTitle>
                            <p className="text-sm leading-7 text-foreground/90">{data.overall}</p>
                        </section>

                        {/* 知识与素养 */}
                        <section className="space-y-4">
                            <SectionTitle>知识与素养</SectionTitle>
                            <div className="grid gap-6 md:grid-cols-2 print:break-inside-avoid">
                                <div className="space-y-2">
                                    <p className="text-sm font-medium text-center text-muted-foreground">
                                        {isWrongMode ? "知识板块掌握度（估算）" : "知识板块得分率"}
                                    </p>
                                    <div className="h-56">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <RadarChart data={data.knowledgeModules} outerRadius="72%">
                                                <PolarGrid />
                                                <PolarAngleAxis dataKey="name" tick={{ fontSize: 12 }} />
                                                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                                                <Radar dataKey="scorePct" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.35} />
                                            </RadarChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 justify-center">
                                        {data.knowledgeModules.map((m) => (
                                            <span key={m.name} className="text-xs text-muted-foreground">
                                                {m.name} {pct(m.scorePct)}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <p className="text-sm font-medium text-center text-muted-foreground">
                                        {isWrongMode ? "学科素养短板（越低越薄弱）" : "学科素养得分率"}
                                    </p>
                                    <div className="h-56">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <RadarChart data={data.literacy} outerRadius="72%">
                                                <PolarGrid />
                                                <PolarAngleAxis dataKey="name" tick={{ fontSize: 12 }} />
                                                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                                                <Radar dataKey="scorePct" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.35} />
                                            </RadarChart>
                                        </ResponsiveContainer>
                                    </div>
                                    {literacyDetails.length > 0 && (
                                        <div className="flex flex-wrap gap-x-4 gap-y-1 justify-center">
                                            {literacyDetails.map((m) => (
                                                <span key={m.name} className="text-xs text-muted-foreground">
                                                    {m.name} {m.got}/{m.total}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            {!isWrongMode && difficulty.length > 0 && (
                                <div className="space-y-2 print:break-inside-avoid">
                                    <p className="text-sm font-medium text-muted-foreground">各难度得分{totalGot > 0 ? `（合计 ${totalGot}/${fullScore}）` : ""}</p>
                                    <div className="space-y-2">
                                        {difficulty.map((d) => {
                                            const rate = d.total > 0 ? (d.got / d.total) * 100 : 0;
                                            return (
                                                <div key={d.level} className="flex items-center gap-3">
                                                    <span className="text-sm w-16 shrink-0">{d.level}</span>
                                                    <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full bg-primary/70"
                                                            style={{ width: `${Math.min(100, rate)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-sm text-muted-foreground w-24 text-right shrink-0">
                                                        {d.got}/{d.total} {pct(rate)}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* 失分分析 / 错因分析 */}
                        <section className="space-y-3">
                            <div className="flex items-center justify-between print:break-inside-avoid">
                                <SectionTitle>{isWrongMode ? "错因分析" : "失分分析"}</SectionTitle>
                                {isWrongMode ? (
                                    questionCount > 0 && (
                                        <span className="text-sm text-destructive">共 {questionCount} 道错题</span>
                                    )
                                ) : (
                                    data.lossAnalysis.totalLost > 0 && (
                                        <span className="text-sm text-destructive">共失 {data.lossAnalysis.totalLost} 分</span>
                                    )
                                )}
                            </div>
                            <div className="space-y-3">
                                {data.lossAnalysis.items.map((item, idx) => (
                                    <div key={idx} className="border rounded-lg p-4 space-y-2 print:break-inside-avoid">
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <span className="font-semibold text-sm">
                                                {String(idx + 1).padStart(2, "0")} {item.title}
                                            </span>
                                            <span className="text-sm text-destructive">
                                                {isWrongMode ? `涉及 ${item.lostPoints} 题` : `失 ${item.lostPoints} 分`}
                                            </span>
                                            {item.questions && (
                                                <span className="text-sm text-muted-foreground ml-auto">{item.questions}</span>
                                            )}
                                        </div>
                                        {item.problem && (
                                            <p className="text-sm leading-6">
                                                <span className="font-medium">问题：</span>
                                                {item.problem}
                                            </p>
                                        )}
                                        {item.improvement && (
                                            <p className="text-sm leading-6">
                                                <span className="font-medium">改进：</span>
                                                {item.improvement}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* 下一步学习建议 */}
                        <section className="space-y-3">
                            <SectionTitle>下一步学习建议</SectionTitle>
                            <div className="space-y-3">
                                {data.suggestions.map((s, idx) => (
                                    <div key={idx} className="border rounded-lg p-4 space-y-2 print:break-inside-avoid">
                                        <p className="font-semibold text-sm">
                                            {String(idx + 1).padStart(2, "0")} {s.title}
                                        </p>
                                        {s.practicePoint && (
                                            <p className="text-sm leading-6">
                                                <span className="font-medium">练习要点：</span>
                                                {s.practicePoint}
                                            </p>
                                        )}
                                        {s.selfCheck && (
                                            <p className="text-sm leading-6">
                                                <span className="font-medium">自查标准：</span>
                                                {s.selfCheck}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                            {data.examTips.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-2 print:break-inside-avoid">
                                    <span className="text-sm font-medium">{isWrongMode ? "复习提醒" : "考前提醒"}</span>
                                    {data.examTips.map((tip, idx) => (
                                        <span key={idx} className="text-xs bg-secondary text-secondary-foreground rounded-full px-3 py-1">
                                            {tip}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </section>
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}
