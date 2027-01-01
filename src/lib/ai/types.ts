// Re-export the Zod-validated type from schema.ts
export type { ParsedQuestionFromSchema as ParsedQuestion } from './schema';
export type { ExamAnalysisFromSchema as ExamAnalysisResult } from './schema';
export type { WrongQuestionAnalysisFromSchema as WrongQuestionAnalysisResult } from './schema';
import type { ParsedQuestionFromSchema } from './schema';
import type { ExamAnalysisFromSchema } from './schema';
import type { WrongQuestionAnalysisFromSchema } from './schema';

// Import and re-export MistakeStatus from the single source of truth
import type { MistakeStatus } from '../mistake-status';
export type { MistakeStatus };

export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'harder';

export interface ReanswerQuestionResult {
    answerText: string;
    analysis: string;
    knowledgePoints: string[];
    wrongAnswerText: string;
    mistakeAnalysis: string;
    mistakeStatus: MistakeStatus;
}

export interface GeogebraAnalysisResult {
    suitable: boolean;
    commands: string[];
    description: string;
}

export interface KnowledgeTagsOptions {
    answerText?: string;
    analysis?: string;
    subject?: string;
    gradeSemester?: string;
}

export interface VocabExamplesResult {
    examples: { en: string; zh: string }[];
}

export interface ClassifyDocumentResult {
    docType: 'textbook' | 'guide' | 'exercise' | 'exam';
    subject: string | null; // 候选学科列表中的名称，无法判断时为 null
}

export interface ExamAnalysisImage {
    data: string; // base64（不含 data: 前缀）
    mimeType: string;
}

export interface ExamAnalysisContext {
    studentName?: string;
    classInfo?: string;
    examNameHint?: string; // 试卷名提示（来自文件名/用户输入，供 AI 对照）
    wrongItemsText?: string; // 错题记录文本（来自错题本按题目来源匹配）
    hasStudentAnswers: boolean; // 是否提供了学生作答图片
}

export interface WrongQuestionAnalysisContext {
    studentName?: string;
    classInfo?: string;
    sources: string[]; // 选中的题目来源列表
    wrongItemsText: string; // 错题清单文本（含题号/错答/解析/知识点/章节路径）
    attachedImageCount: number; // 实际附带的错题图片数（与图片顺序一一对应的说明）
    truncated: boolean; // 错题超过上限被截断
}

export interface AIService {
    analyzeImage(imageBase64: string, mimeType?: string, language?: 'zh' | 'en', grade?: 7 | 8 | 9 | 10 | 11 | 12 | null, subject?: string | null, gradeSemester?: string | null): Promise<ParsedQuestionFromSchema>;
    generateSimilarQuestion(originalQuestion: string, knowledgePoints: string[], language?: 'zh' | 'en', difficulty?: DifficultyLevel, gradeSemester?: string | null): Promise<ParsedQuestionFromSchema>;
    reanswerQuestion(questionText: string, language?: 'zh' | 'en', subject?: string | null, imageBase64?: string, gradeSemester?: string | null): Promise<ReanswerQuestionResult>;
    analyzeForGeogebra(questionText: string, answerText: string, analysis: string): Promise<GeogebraAnalysisResult>;
    suggestKnowledgeTags(questionText: string, options?: KnowledgeTagsOptions): Promise<string[]>;
    generateVocabExamples(word: string, sentence?: string): Promise<VocabExamplesResult>;
    classifyDocument(filename: string, textExcerpt: string, subjectNames: string[]): Promise<ClassifyDocumentResult>;
    analyzeExamPaper(paperImages: ExamAnalysisImage[], studentImages: ExamAnalysisImage[], context: ExamAnalysisContext): Promise<ExamAnalysisFromSchema>;
    analyzeWrongQuestions(images: ExamAnalysisImage[], context: WrongQuestionAnalysisContext): Promise<WrongQuestionAnalysisFromSchema>;
}

export interface AIConfig {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    maxTokens?: number;         // 输出上限（思考型模型如 GLM 的思考内容也计入，试卷分析等长输出场景需调高）
    // Azure OpenAI 特有字段
    azureDeployment?: string;   // Azure 部署名称
    azureApiVersion?: string;   // API 版本 (如 2024-02-15-preview)
}
