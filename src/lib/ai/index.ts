import { AIService } from "./types";
import { GeminiProvider } from "./gemini-provider";
import { OpenAIProvider } from "./openai-provider";
import { AzureOpenAIProvider } from "./azure-provider";

export * from "./types";

import { getAppConfig, getActiveOpenAIConfig } from "../config";
import { createLogger } from "../logger";

const logger = createLogger('ai');

export function getAIService(): AIService {
    // Always get fresh config
    const config = getAppConfig();
    const provider = config.aiProvider;

    if (provider === "openai") {
        const activeConfig = getActiveOpenAIConfig();
        logger.info({ activeInstance: activeConfig?.name }, 'Using OpenAI Provider');
        return new OpenAIProvider(activeConfig);
    } else if (provider === "azure") {
        logger.info({ deployment: config.azure?.deploymentName }, 'Using Azure OpenAI Provider');
        return new AzureOpenAIProvider(config.azure);
    } else {
        logger.info('Using Gemini Provider');
        return new GeminiProvider(config.gemini);
    }
}

// 试卷分析助手专用：config.examAnalysisAI 设置了 apiKey 时走独立厂商配置，否则回退全局 provider
export function getExamAnalysisAIService(): AIService {
    const override = getAppConfig().examAnalysisAI;
    if (!override?.apiKey) {
        return getAIService();
    }
    logger.info({ provider: override.provider || 'openai', model: override.model }, 'Using dedicated ExamAnalysis AI');
    if (override.provider === 'gemini') {
        return new GeminiProvider(override);
    }
    if (override.provider === 'azure') {
        return new AzureOpenAIProvider({
            apiKey: override.apiKey,
            endpoint: override.baseUrl,
            deploymentName: override.model,
            maxTokens: override.maxTokens,
        });
    }
    return new OpenAIProvider(override);
}

