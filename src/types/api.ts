import { ParsedQuestion } from "@/lib/ai/types";

// 通用分页响应类型
export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface Tag {
    id: string;
    name: string;
    category: string;
    subject: string;
    subcategory?: string | null;
    createdAt: string;
    updatedAt: string;
    _count?: {
        errorItems: number;
    };
}

// AI Model types
export interface AIModel {
    id: string;
    name: string;
    owned_by?: string;
}

export interface ModelsResponse {
    models: AIModel[];
    error?: string;
}

export interface Notebook {
    id: string;
    name: string;
    userId: string;
    type?: "error" | "vocab"; // 错题本类型：error 普通错题本 | vocab 英语词汇本
    createdAt: string;
    updatedAt: string;
    reviewCount?: number;
    masteredCount?: number;
    _count?: {
        errorItems: number;
        vocabEntries?: number;
    };
}

// 知识库 PDF 文档元数据（文件内容经 /api/knowledge/[id]/file 流式获取）
export interface KnowledgeDoc {
    id: string;
    userId: string;
    filename: string;
    displayName: string;
    docType: string; // "textbook" | "guide" | "exercise" | "exam"
    size: number; // 字节数
    subjectId: string | null;
    subject?: { id: string; name: string } | null;
    createdAt: string;
    updatedAt: string;
}

// 英语词汇词条（词典字段来自 ECDICT，查词未命中时为空）
export interface VocabularyEntry {
    id: string;
    userId: string;
    subjectId: string;
    subject?: Notebook | null;
    word: string;
    phonetic?: string | null;
    translation?: string | null;
    definition?: string | null;
    pos?: string | null;
    collins?: number | null;
    oxford?: number | null;
    tags?: string | null;
    exchange?: string | null;
    oxfordHtml?: string | null; // 完整牛津词典 HTML
    oxfordExamples?: string | null; // JSON [{en, zh}]，牛津例句
    dictSource?: string | null; // "oxford" | "ecdict"
    sentence?: string | null;
    aiExamples?: string | null; // JSON [{en, zh}]
    note?: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface ErrorItem {
    id: string;
    userId: string;
    subjectId?: string | null;
    subject?: Notebook | null;
    originalImageUrl: string;
    ocrText?: string | null;
    questionText?: string | null;
    questionImages?: string | null; // JSON array of image objects
    answerText?: string | null;
    answerImages?: string | null; // JSON array of image objects
    analysis?: string | null;
    analysisImages?: string | null; // JSON array of image objects
    wrongAnswerText?: string | null;
    mistakeAnalysis?: string | null;
    mistakeStatus?: 'not_attempted' | 'wrong_attempt' | 'unknown' | string | null;
    customMistakeStatus?: string | null;
    knowledgePoints?: string | null;

    source?: string | null;
    errorType?: string | null;
    userNotes?: string | null;
    tags?: Tag[];

    masteryLevel: number;
    gradeSemester?: string | null;
    paperLevel?: string | null;
    questionNumber?: string | null; // 题号
    printCount?: number | null; // 打印次数（用户手动维护 + 打印时勾选自增）
    answerTime?: string | null; // 答题时间
    hasAnalysis?: boolean; // 列表瘦身标记：有解析内容（full=1 请求时不返回）
    hasAnswer?: boolean; // 列表瘦身标记：有答题内容（full=1 请求时不返回）

    createdAt: string;
    updatedAt: string;
}

// For creation/updates
export interface CreateErrorItemRequest extends ParsedQuestion {
    originalImageUrl: string;
    subjectId?: string;
    gradeSemester?: string;
    paperLevel?: string;
    questionNumber?: string;
}

export type AnalyzeResponse = ParsedQuestion;

export interface UserProfile {
    id: string;
    email: string;
    name?: string | null;
    educationStage?: string | null;
    enrollmentYear?: number | null;
    role: string;
    isActive: boolean;
}

export interface UpdateUserProfileRequest {
    name?: string;
    email?: string;
    educationStage?: string;
    enrollmentYear?: number;
    password?: string;
}

export interface OpenAIInstance {
    id: string;           // 唯一标识 (UUID)
    name: string;         // 用户自定义名称
    apiKey: string;
    baseUrl: string;
    model: string;
}

export interface AppConfig {
    aiProvider: 'gemini' | 'openai' | 'azure';
    allowRegistration?: boolean;
    openai?: {
        instances?: OpenAIInstance[];
        activeInstanceId?: string;
    };
    gemini?: {
        apiKey?: string;
        baseUrl?: string;
        model?: string;
    };
    azure?: {
        apiKey?: string;
        endpoint?: string;       // Azure 资源端点 (https://xxx.openai.azure.com)
        deploymentName?: string; // 部署名称
        apiVersion?: string;     // API 版本 (如 2024-02-15-preview)
        model?: string;          // 显示用模型名 (如 gpt-4o)
    };
    prompts?: {
        analyze?: string;
        similar?: string;
        knowledgeTags?: string;
        examAnalysis?: string;
        examAnalysisExample?: string;
        wrongQuestionAnalysis?: string;
        wrongQuestionAnalysisExample?: string;
    };
    chatAssistant?: {
        skills?: {
            queryErrorItems?: boolean; // 错题查询技能（AI 助手 query_error_items 工具）
        };
    };
    timeouts?: {
        analyze?: number; // 毫秒
    };
    defaultUseAI?: boolean; // 默认使用AI分析
}


export interface AnalyticsData {
    totalErrors: number;
    masteredCount: number;
    masteryRate: number;
    subjectStats: { name: string; value: number }[];
    activityData: { date: string; count: number }[];
}

export interface PracticeStatsData {
    subjectStats: { name: string; value: number }[];
    activityStats: { date: string; total: number; correct: number;[key: string]: number | string }[];
    difficultyStats: { name: string; value: number }[];
    overallStats: { total: number; correct: number; rate: string };
}

export interface TagStats {
    tag: string;
    count: number;
}

export interface TagStatsResponse {
    stats: TagStats[];
}

export interface TagSuggestionsResponse {
    suggestions: string[];
}

export interface AdminUser extends UserProfile {
    createdAt: string;
    _count: {
        errorItems: number;
        practiceRecords: number;
    };
}

export interface AdminDashboardData {
    overview: {
        totalUsers: number;
        totalErrorItems: number;
        totalPracticeRecords: number;
        totalSubjects: number;
    };
    userStats: AdminUserStats[];
    subjectDistribution: { name: string; count: number }[];
    dailyTrend: { date: string; count: number }[];
    masteryDistribution: {
        new: number;
        reviewing: number;
        mastered: number;
    };
}

export interface AdminUserStats {
    id: string;
    name: string | null;
    email: string;
    role: string;
    isActive: boolean;
    createdAt: string;
    educationStage: string | null;
    enrollmentYear: number | null;
    errorCount: number;
    practiceCount: number;
    notebookCount: number;
}

export interface AdminUserDetail {
    user: {
        id: string;
        name: string | null;
        email: string;
        role: string;
        isActive: boolean;
        createdAt: string;
        educationStage: string | null;
        enrollmentYear: number | null;
    };
    notebooks: { id: string; name: string; errorCount: number }[];
    errorCount: number;
    practiceCount: number;
    notebookCount: number;
    recent7DaysCount: number;
    masteryDistribution: {
        new: number;
        reviewing: number;
        mastered: number;
    };
    subjectDistribution: { name: string; count: number }[];
    recentErrorItems: {
        id: string;
        questionText: string | null;
        ocrText: string | null;
        masteryLevel: number;
        createdAt: string;
        subject: { name: string } | null;
    }[];
}

export interface RegisterRequest {
    name: string;
    email: string;
    password: string;
    educationStage: string;
    enrollmentYear: number;
}
