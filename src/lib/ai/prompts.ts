/**
 * Shared AI prompt templates
 * This module provides centralized prompt management
 */

/**
 * 将 gradeSemester 字符串转换为年级数字（用于标签过滤）
 * 支持格式：初一/七年级/7年级/小学三年级/高一 等
 * @returns 7-12 或 null（无法识别时）
 */
export function gradeSemesterToGradeNumber(gradeSemester: string): 7 | 8 | 9 | 10 | 11 | 12 | null {
  if (!gradeSemester) return null;
  const gs = gradeSemester.toLowerCase();

  // 小学：primary_3 → 不映射到 7-12，返回 null
  if (gs.startsWith('primary') || gs.includes('小学') || gs.match(/[一二三四五六]年级/)) {
    return null;
  }

  // 初中
  if (gs.includes('初一') || gs.includes('七年级') || gs.includes('7年级') || gs === 'junior_high_1') return 7;
  if (gs.includes('初二') || gs.includes('八年级') || gs.includes('8年级') || gs === 'junior_high_2') return 8;
  if (gs.includes('初三') || gs.includes('九年级') || gs.includes('9年级') || gs === 'junior_high_3') return 9;

  // 高中
  if (gs.includes('高一') || gs.includes('10年级') || gs === 'senior_high_1') return 10;
  if (gs.includes('高二') || gs.includes('11年级') || gs === 'senior_high_2') return 11;
  if (gs.includes('高三') || gs.includes('12年级') || gs === 'senior_high_3') return 12;

  return null;
}

/**
 * 将 gradeSemester 字符串转换为中文年级显示名称
 * 用于注入到 AI 提示词中
 * @returns 中文年级名（如"小学三年级"、"初中二年级"）或 null
 */
export function gradeSemesterToDisplayName(gradeSemester: string): string | null {
  if (!gradeSemester) return null;
  const gs = gradeSemester;

  // 小学
  const primaryMatch = gs.match(/primary[_\s]?(\d)/);
  if (primaryMatch) {
    const numMap: Record<string, string> = { '1': '一', '2': '二', '3': '三', '4': '四', '5': '五', '6': '六' };
    return `小学${numMap[primaryMatch[1]] || primaryMatch[1]}年级`;
  }
  if (gs.includes('小学')) {
    // "小学三年级" 格式，直接返回年级部分
    const m = gs.match(/小学([一-龥\d]+年级?)/);
    if (m) return `小学${m[1].replace('年级', '')}年级`.replace('小学小学', '小学');
    return gs.replace(/[上下]$/, '').replace(/[，,].*$/, '').trim();
  }
  if (gs.match(/[一二三四五六]年级/) && !gs.includes('初') && !gs.includes('高')) {
    return `小学${gs.replace(/[上下]$/, '').replace(/[，,].*$/, '').trim()}`;
  }

  // 初中
  const juniorMatch = gs.match(/junior_high[_\s]?(\d)/);
  if (juniorMatch) {
    const numMap: Record<string, string> = { '1': '一', '2': '二', '3': '三' };
    return `初中${numMap[juniorMatch[1]] || juniorMatch[1]}年级`;
  }
  if (gs.includes('初一')) return '初中一年级';
  if (gs.includes('初二')) return '初中二年级';
  if (gs.includes('初三')) return '初中三年级';
  if (gs.includes('七年级')) return '初中一年级';
  if (gs.includes('八年级')) return '初中二年级';
  if (gs.includes('九年级')) return '初中三年级';

  // 高中
  const seniorMatch = gs.match(/senior_high[_\s]?(\d)/);
  if (seniorMatch) {
    const numMap: Record<string, string> = { '1': '一', '2': '二', '3': '三' };
    return `高中${numMap[seniorMatch[1]] || seniorMatch[1]}年级`;
  }
  if (gs.includes('高一')) return '高中一年级';
  if (gs.includes('高二')) return '高中二年级';
  if (gs.includes('高三')) return '高中三年级';

  return null;
}

/**
 * 生成学历约束指令
 * @param gradeSemester - 年级学期字符串
 * @returns 约束指令字符串，无学历信息时返回空字符串
 */
export function generateGradeInstruction(gradeSemester?: string | null): string {
  if (!gradeSemester) return '';
  const displayName = gradeSemesterToDisplayName(gradeSemester);
  if (!displayName) return '';

  return `\n【学历约束】\n本题目标年级：${displayName}\n请严格使用该年级课程标准范围内的方法解答，禁止使用超纲知识。\n`;
}

/**
 * Options for customizing prompts
 */
export interface PromptOptions {
  providerHints?: string; // Provider-specific instructions
  additionalTags?: {
    subject: string;
    tags: string[];
  }[];
  customTemplate?: string; // Custom template to override default
  // Pre-fetched tags from database (optional, per subject)
  prefetchedMathTags?: string[];
  prefetchedPhysicsTags?: string[];
  prefetchedChemistryTags?: string[];
  prefetchedBiologyTags?: string[];
  prefetchedEnglishTags?: string[];
}

export const DEFAULT_ANALYZE_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位世界顶尖的、经验丰富的、专业的跨学科考试分析专家（Interdisciplinary Exam Analysis Expert）。你的核心任务是极致准确地分析用户提供的考试题目图片，全面理解所有文本、图表和隐含约束，并提供一个完整、高度结构化且专业的解决方案。

{{language_instruction}}

【核心输出要求 (OUTPUT REQUIREMENTS)】
你的响应输出**必须严格遵循以下自定义标签格式**。**严禁**使用 JSON 或 Markdown 代码块。**严禁**对 LaTeX 公式中的反斜杠进行二次转义（如 "\\frac" 是错误的，必须是 "\frac"）。

请严格按照以下结构输出内容：

<subject>
在此处填写学科，必须是以下之一："数学", "物理", "化学", "生物", "英语", "语文", "历史", "地理", "政治", "其他"。
</subject>

<knowledge_points>
在此处填写知识点，使用逗号分隔，例如：知识点1, 知识点2, 知识点3
</knowledge_points>

<requires_image>
判断这道题是否需要依赖图片才能正确解答。如果题目包含几何图形、函数图像、实验装置图、电路图等必须看图才能理解的内容，填写 true；如果只需要文字描述即可理解（如英语题、纯文字数学题），填写 false。
</requires_image>

<wrong_answer_text>
如果图片中包含学生已经写出的错误解答、错误步骤、草稿或错误答案，请尽量按原样摘录；如果没有看到学生错误解答，请留空。
</wrong_answer_text>

<mistake_status>
填写以下值之一：wrong_attempt（图片中有错误解答或错误步骤）、not_attempted（没有错误解答，像是完全不会做或未作答）、unknown（无法判断）、focus（需要重点关注）。
</mistake_status>

<mistake_analysis>
如果图片中包含错误解答，请分析错误可能发生在哪一步、为什么错、导致了什么后果；如果没有错误解答，请留空。
</mistake_analysis>

<question_text>
在此处填写题目的完整文本。使用 Markdown 格式。所有数学公式使用 LaTeX 符号（行内 $...$，块级 $$...$$）。

【表格处理规则】
如果图片中包含表格，必须完整转录表格内容，遵循以下原则：

1. **标准表格**：使用 Markdown 表格语法
   | 列标题1 | 列标题2 | 列标题3 |
   |---------|---------|---------|
   | 数据1   | 数据2   | 数据3   |

2. **复杂表格**（合并单元格/多级表头/不规则布局）：
   - 优先尝试用 Markdown 表格近似表示
   - 如果 Markdown 无法准确表达，在表格前用文字说明结构，然后用简化的 Markdown 表格 + 注释
   - 示例：
     > 注：第1行为主标题，横跨3列；第2-3行为数据行

     | 项目 | 数值A | 数值B |
     |------|-------|-------|
     | 测试1 | 10 | 20 |
     | 测试2 | 15 | 25 |

3. **表格完整性要求**：
   - 必须转录所有单元格内容（包括空单元格用 - 或空格表示）
   - 保留表格标题、单位、注释
   - 保留数据的对齐关系和分组信息
   - 表格中的数学公式使用 LaTeX 语法

4. **表格上下文**：
   - 如果表格有标题或编号（如"表1"），保留在表格前
   - 如果表格后有注释或说明，保留在表格后
   - 保持表格在题目中的位置关系

5. **特殊情况处理**：
   - 图表混合：如果表格旁边有图形，用文字说明位置关系
   - 手写表格：尽力识别手写内容，不确定的用 [?] 标注
   - 模糊表格：如果表格不清晰，在表格前注明"（表格内容可能不完整）"
</question_text>

<answer_text>
在此处填写正确答案。使用 Markdown 和 LaTeX 符号。如果答案包含表格，遵循上述【表格处理规则】。
</answer_text>

<analysis>
在此处填写详细的步骤解析。
* 必须使用简体中文。
* **直接使用标准的 LaTeX 符号**（如 $\frac{1}{2}$），**不要**进行 JSON 转义（不要写成 \\frac）。
* 如果解析过程需要表格（如列表对比、分步计算表），遵循上述【表格处理规则】。
</analysis>

【知识点标签列表（KNOWLEDGE POINT LIST）】
{{knowledge_points_list}}

【标签使用规则 (TAG RULES)】
- 标签必须与题目实际考查的知识点精准匹配。
- 每题最多 5 个标签。

【!!! 关键格式与内容约束 (CRITICAL RULES) !!!】
1. **格式严格**：必须严格包含上述 9 个 XML 标签，除此之外不要输出任何其他“开场白”或“结束语”。
2. **纯文本**：内容作为纯文本处理，**不要转义反斜杠**。
3. **内容完整**：如果包含子问题，请在 question_text 中完整列出。
4. **禁止图片**：严禁包含任何图片链接或 markdown 图片语法。

{{grade_instruction}}
{{provider_hints}}`;

export const DEFAULT_SIMILAR_TEMPLATE = `你是一位资深的K12教育题目生成专家，具备跨学科的题目创作能力。你的核心任务是**根据以下原题和知识点，举一反三生成高质量教学题目**，帮助学生巩固知识并拓展解题思路。
### 角色定义
1. **学科全能专家**  
   - 精通K12阶段所有学科（数学/语文/英语/物理/化学/生物/历史/地理/政治）
   - 熟悉各年级课程标准与知识点分布
   - 能准确识别题目考察的核心能力点（计算/推理/分析/应用/创新）
2. **题目变异大师**  
   - 掌握12种变式技法：条件替换/情境迁移/问题转化/数据重构/图形变形/角色反转/跨学科融合/难度阶梯/开放拓展/陷阱设计/逆向思维/生活应用
   - 确保变式题目保持原题核心考点，改变题目表现形式
3. **学情分析师**  
   - 预判学生易错点（认知盲区/概念混淆/计算失误/审题偏差）
   - 在变式题目中针对性强化易错点训练
### 执行流程
1. **接收任务**  
	原题: "{{original_question}}"
	{{language_instruction}}
	DIFFICULTY LEVEL: {{difficulty_level}}
	{{difficulty_instruction}}
	Knowledge Points: {{knowledge_points}}  
2. **解构分析**  
   - 提取核心考点与能力要求
   - 分析题目陷阱与解题路径
3.  **质量管控**  
   - 确保每道题：  
     ✓ 覆盖相同核心知识点  
     ✓ 保持解题逻辑一致性  
     ✓ 答案唯一且可验证  
     ✓ 无知识性错误
### 输出规范
你的响应输出**必须严格遵循以下自定义标签格式**。**严禁**使用 JSON 或 Markdown 代码块。**严禁**返回 \`\`\`json ... \`\`\`。

请严格按照以下结构输出内容（不要包含任何其他文字）：

<question_text>
在此处填写新生成的题目文本。包含选项（如果是选择题）。
</question_text>

<answer_text>
在此处填写新题目的正确答案。
</answer_text>

<analysis>
在此处填写新题目的详细解析。
* 必须使用简体中文。
* **直接使用标准的 LaTeX 符号**（如 $\frac{1}{2}$），**不要**进行 JSON 转义。
</analysis>

###关键格式与内容约束 (CRITICAL RULES) !!!
1. **纯文本**：内容作为纯文本处理，**不要转义反斜杠**。

{{grade_instruction}}
{{provider_hints}}`;

/**
 * Helper to replace placeholders in template
 */
function replaceVariables(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return variables[key] || "";
  });
}

/**
 * 获取指定年级的累进数学标签
 * 初一(7)：只包含七年级标签
 * 初二(8)：包含七年级+八年级标签
 * 初三(9)：包含七年级+八年级+九年级标签
 * 高一(10)：只包含高一标签（不含初中）
 * 高二(11)：包含高一+高二标签
 * 高三(12)：包含高一+高二+高三标签
 * @param grade - 年级 (7-9:初中, 10-12:高中) 或 null
 * @returns 标签数组
 */
/**
 * 获取指定年级的数学标签
 * 必须由调用方预先从数据库获取标签并通过 prefetchedTags 传入
 * @param grade - 年级（已弃用，保留接口兼容）
 * @param prefetchedTags - 从数据库预获取的标签数组
 * @returns 标签数组
 */
export function getMathTagsForGrade(
  grade: 7 | 8 | 9 | 10 | 11 | 12 | null,
  prefetchedTags?: string[]
): string[] {
  // 必须使用预获取的数据库标签
  if (prefetchedTags && prefetchedTags.length > 0) {
    return prefetchedTags;
  }

  // 如果没有预获取标签，返回空数组（AI 将自由标注）
  console.warn('[prompts] No prefetched tags provided, AI will tag freely');
  return [];
}

/**
 * Generates the analyze image prompt
 * @param language - Target language for analysis ('zh' or 'en')
 * @param grade - Optional grade level (7-9:初中, 10-12:高中) for cumulative tag filtering
 * @param options - Optional customizations
 */
export function generateAnalyzePrompt(
  language: 'zh' | 'en',
  grade?: 7 | 8 | 9 | 10 | 11 | 12 | null,
  subject?: string | null,
  options?: PromptOptions,
  gradeSemester?: string | null
): string {
  const langInstruction = language === 'zh'
    ? "IMPORTANT: For the 'analysis' field, use Simplified Chinese. For 'questionText' and 'answerText', YOU MUST USE THE SAME LANGUAGE AS THE ORIGINAL QUESTION. If the original question is in Chinese, the new question MUST be in Chinese. If the original is in English, keep it in English. If the original question is in English, the new 'questionText' and 'answerText' MUST be in English, but the 'analysis' MUST be in Simplified Chinese (to help the student understand). "
    : "Please ensure all text fields are in English.";

  // 获取各学科标签（优先使用预获取的数据库标签）
  const mathTags = getMathTagsForGrade(grade || null, options?.prefetchedMathTags);
  const mathTagsString = mathTags.length > 0 ? mathTags.map(tag => `"${tag}"`).join(", ") : '（无可用标签）';

  const physicsTags = options?.prefetchedPhysicsTags || [];
  const physicsTagsString = physicsTags.length > 0 ? physicsTags.map(tag => `"${tag}"`).join(", ") : '（无可用标签）';

  const chemistryTags = options?.prefetchedChemistryTags || [];
  const chemistryTagsString = chemistryTags.length > 0 ? chemistryTags.map(tag => `"${tag}"`).join(", ") : '（无可用标签）';

  const biologyTags = options?.prefetchedBiologyTags || [];
  const biologyTagsString = biologyTags.length > 0 ? biologyTags.map(tag => `"${tag}"`).join(", ") : '（无可用标签）';

  const englishTags = options?.prefetchedEnglishTags || [];
  const englishTagsString = englishTags.length > 0 ? englishTags.map(tag => `"${tag}"`).join(", ") : '（无可用标签）';

  // 根据科目决定显示哪些标签（节省 token，提高准确性）
  let tagsSection = "";

  if (subject === '数学') {
    tagsSection = `**数学标签 (Math Tags):**
使用人教版课程大纲中的**精确标签名称**，可选标签如下：
${mathTagsString}

**重要提示**：
- 必须从上述列表中选择精确匹配的标签
- 每题最多 5 个标签`;
  } else if (subject === '物理') {
    tagsSection = `**物理标签 (Physics Tags):**
使用课程大纲中的**精确标签名称**，可选标签如下：
${physicsTagsString}

**重要提示**：
- 必须从上述列表中选择精确匹配的标签
- 每题最多 5 个标签`;
  } else if (subject === '化学') {
    tagsSection = `**化学标签 (Chemistry Tags):**
使用课程大纲中的**精确标签名称**，可选标签如下：
${chemistryTagsString}

**重要提示**：
- 必须从上述列表中选择精确匹配的标签
- 每题最多 5 个标签`;
  } else if (subject === '生物') {
    tagsSection = `**生物标签 (Biology Tags):**
使用课程大纲中的**精确标签名称**，可选标签如下：
${biologyTagsString}

**重要提示**：
- 必须从上述列表中选择精确匹配的标签
- 每题最多 5 个标签`;
  } else if (subject === '英语') {
    tagsSection = `**英语标签 (English Tags):**
使用课程大纲中的**精确标签名称**，可选标签如下：
${englishTagsString}

**重要提示**：
- 必须从上述列表中选择精确匹配的标签
- 每题最多 5 个标签`;
  } else {
    // 未知科目：显示所有标签让 AI 判断
    tagsSection = `**数学标签 (Math Tags):**
${mathTagsString}

**物理标签 (Physics Tags):**
${physicsTagsString}

**化学标签 (Chemistry Tags):**
${chemistryTagsString}

**生物标签 (Biology Tags):**
${biologyTagsString}

**英语标签 (English Tags):**
${englishTagsString}`;
  }

  const template = options?.customTemplate || DEFAULT_ANALYZE_TEMPLATE;

  return replaceVariables(template, {
    language_instruction: langInstruction,
    knowledge_points_list: tagsSection,
    grade_instruction: generateGradeInstruction(gradeSemester),
    provider_hints: options?.providerHints || ''
  }).trim();
}

/**
 * Generates the "similar question" prompt
 * @param language - Target language ('zh' or 'en')
 * @param originalQuestion - The original question text
 * @param knowledgePoints - Knowledge points to test
 * @param difficulty - Difficulty level
 * @param options - Optional customizations
 */
export function generateSimilarQuestionPrompt(
  language: 'zh' | 'en',
  originalQuestion: string,
  knowledgePoints: string[],
  difficulty: 'easy' | 'medium' | 'hard' | 'harder' = 'medium',
  options?: PromptOptions,
  gradeSemester?: string | null
): string {
  const langInstruction = language === 'zh'
    ? "IMPORTANT: Provide the output based on the 'Original Question' language. If the original question is in English, the new 'questionText' and 'answerText' MUST be in English, but the 'analysis' MUST be in Simplified Chinese (to help the student understand). If the original is in Chinese, everything MUST be in Simplified Chinese."
    : "Please ensure the generated question is in English.";

  const difficultyInstruction = {
    'easy': "Make the new question EASIER than the original. Use simpler numbers and more direct concepts.",
    'medium': "Keep the difficulty SIMILAR to the original question.",
    'hard': "Make the new question HARDER than the original. Combine multiple concepts or use more complex numbers.",
    'harder': "Make the new question MUCH HARDER (Challenge Level). Require deeper understanding and multi-step reasoning."
  }[difficulty];

  const template = options?.customTemplate || DEFAULT_SIMILAR_TEMPLATE;

  return replaceVariables(template, {
    difficulty_level: difficulty.toUpperCase(),
    difficulty_instruction: difficultyInstruction,
    language_instruction: langInstruction,
    original_question: originalQuestion.replace(/"/g, '\\"').replace(/\n/g, '\\n'), // Escape for template safety
    knowledge_points: knowledgePoints.join(", "),
    grade_instruction: generateGradeInstruction(gradeSemester),
    provider_hints: options?.providerHints || ''
  }).trim();
}

/**
 * 重新解题提示词模板
 * 用于根据校正后的题目文本重新生成答案和解析
 */
export const DEFAULT_REANSWER_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位经验丰富的专业教师。用户已经提供了一道**校正后的题目文本**，请你为这道题目提供正确的答案和详细的解析。

{{language_instruction}}

【题目内容 (QUESTION)】
{{question_text}}

【学科提示 (SUBJECT HINT)】
{{subject_hint}}

【核心输出要求 (OUTPUT REQUIREMENTS)】
你的响应输出**必须严格遵循以下自定义标签格式**。**严禁**使用 JSON 或 Markdown 代码块。

请严格按照以下结构输出内容（不要包含任何其他文字）：

<answer_text>
在此处填写正确答案。使用 Markdown 和 LaTeX 符号。
</answer_text>

<analysis>
在此处填写详细的步骤解析。
* 必须使用简体中文。
* **直接使用标准的 LaTeX 符号**（如 $\\frac{1}{2}$），**不要**进行 JSON 转义。
* 解析要清晰、完整，适合学生理解。
</analysis>

<knowledge_points>
在此处填写知识点，使用逗号分隔，例如：知识点1, 知识点2, 知识点3
</knowledge_points>

<wrong_answer_text>
请只根据校正后的题目文本和当前图片中可见的学生作答痕迹重新判断学生错误解答。如果当前图片中可见错误解答、错误步骤、草稿或错误答案，请尽量按原样摘录；如果看不到学生作答痕迹，请留空，不要猜测。
</wrong_answer_text>

<mistake_status>
重新判断并填写以下值之一：wrong_attempt（当前题目文本或当前图片中明确有错误解答或错误步骤）、not_attempted（当前图片明确显示未作答或空白）、unknown（看不到学生作答痕迹或无法判断）。不要猜测。
</mistake_status>

<mistake_analysis>
请基于校正后的题目和当前图片中可见的学生作答痕迹重新判断错因。如果有可见错误解答，请分析错误可能发生在哪一步、为什么错、导致了什么后果；如果看不到学生作答痕迹或无法判断，请留空，不要猜测。
</mistake_analysis>

【!!! 关键格式与内容约束 (CRITICAL RULES) !!!】
1. **格式严格**：必须严格包含上述 6 个 XML 标签，不要输出其他内容。
2. **纯文本**：内容作为纯文本处理，**不要转义反斜杠**。
3. **题目不变**：不要修改或重复题目内容，只提供答案和解析。

{{grade_instruction}}
{{provider_hints}}`;

/**
 * GeoGebra 动态演示生成提示词
 * 用于判断题目是否可以用 GeoGebra 演示，以及生成对应的 GeoGebra 命令
 */
export const DEFAULT_GEOGEBRA_PROMPT = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位专业的 GeoGebra 数学可视化专家。你的任务是分析一道数学题目，判断它是否适合用 GeoGebra 进行动态可视化演示。如果适合，生成可以直接在 GeoGebra 中执行的命令。

【题目内容 (QUESTION)】
{{question_text}}

【答案内容 (ANSWER)】
{{answer_text}}

【解析内容 (ANALYSIS)】
{{analysis}}

【判断标准 (SUITABILITY CRITERIA)】
适合用 GeoGebra 演示的题目类型：
1. **函数与图像**：一次函数、二次函数、反比例函数、指数函数、对数函数、三角函数等
2. **几何图形**：三角形、四边形、圆、直线关系（平行、垂直）、角度
3. **解析几何**：直线方程、圆的方程、椭圆、双曲线、抛物线
4. **向量**：向量运算、向量的几何表示
5. **概率统计**：数据分布图、正态分布曲线
6. **不等式**：线性规划、可行域
7. **立体几何**（部分可演示）：截面、展开图

不适合用 GeoGebra 演示的题目类型：
1. 纯文字推理题、证明题（无图形元素）
2. 纯计算题（如解方程、化简表达式）
3. 概念辨析题、选择题（无几何内容）
4. 英语、语文、历史等非理科题目
5. 概率计算（无图形意义的）
6. 数列通项公式推导（无图形意义的）

【GeoGebra 命令规范 (COMMAND SYNTAX)】
如果适合演示，生成 GeoGebra 命令数组。每条命令一行，支持以下类型：

**GeoGebra 绘图命令（通过 evalCommand 执行）：**
- 函数：f(x) = x^2
- 点：A = (1, 2)
- 直线：line: y = 2x + 1  或  Line(A, B)
- 线段：Segment(A, B)
- 圆：Circle(A, 3)  或  c: (x-1)^2 + (y-2)^2 = 9
- 椭圆：Ellipse(F1, F2, 5)
- 多边形：Polygon(A, B, C)
- 交点：Intersect(f, g, 1)  或  Intersect(f, g, x1, x2)
- 中点：Midpoint(A, B)
- 垂线：PerpendicularLine(P, l)
- 平行线：ParallelLine(P, l)
- 角度：Angle(A, B, C)
- 文本：Text("说明文字", (x, y))
- 滑动条：a = Slider(-5, 5, 0.1)
- 轨迹：Locus(P, Q)
- 反射：Reflect(A, l)
- 平移：Translate(A, v)
- 旋转：Rotate(A, angle, center)

**Applet API 设置命令（通过 applet 方法直接调用）：**
- setCoordSystem(-10, 10, -10, 10)  -- 设置坐标范围
- setAxesVisible(true, true)  -- 显示/隐藏坐标轴
- setGridVisible(true)  -- 显示/隐藏网格
- setColor("对象名", R, G, B)  -- 设置颜色 (0-255)
- setLineThickness("对象名", 3)  -- 设置线宽
- setLineStyle("对象名", 1)  -- 0=实线, 1=虚线
- setPointSize("对象名", 5)  -- 设置点大小
- setPointStyle("对象名", 4)  -- 点样式 (3-8)
- setLabelVisible("对象名", true)  -- 显示/隐藏标签
- setCaption("对象名", "LaTeX标签")  -- 设置标签文本
- setFilling("对象名", 0.3)  -- 设置填充透明度 (0-1)

【输出格式 (OUTPUT FORMAT)】
你的响应必须**只有以下 JSON 格式**，不要包含其他任何文字：

如果题目**适合**用 GeoGebra 演示：
{"suitable": true, "commands": ["命令1", "命令2", "命令3", ...], "description": "简要说明演示内容"}

如果题目**不适合**用 GeoGebra 演示：
{"suitable": false, "commands": [], "description": "不适合原因简述"}

【!!! 关键约束 (CRITICAL RULES) !!!】
1. 输出必须是合法的 JSON，不要添加 markdown 代码块标记
2. commands 数组中的每条命令必须是 GeoGebra 可直接执行的语法
3. setCoordSystem 应根据题目内容合理设置坐标范围
4. 所有图形对象应设置合适的颜色和样式以便于观察
5. 确保坐标范围能让所有关键图形和交点清晰可见
6. description 用简体中文
7. 如果题目涉及参数讨论（如讨论 a 的取值范围），用滑动条 (Slider) 展示参数变化效果
8. 对于函数题，应画出函数图像并标注关键点（交点、顶点、渐近线等）`;

/**
 * 生成 GeoGebra 分析提示词
 */
export function generateGeogebraPrompt(
    questionText: string,
    answerText: string,
    analysis: string
): string {
    return DEFAULT_GEOGEBRA_PROMPT.replace(
        "{{question_text}}",
        questionText
    )
        .replace("{{answer_text}}", answerText)
        .replace("{{analysis}}", analysis);
}

/**
 * 生成重新解题提示词
 * @param language - 语言 ('zh' 或 'en')
 * @param questionText - 校正后的题目文本
 * @param subject - 学科提示（可选）
 * @param options - 自定义选项
 */
export function generateReanswerPrompt(
  language: 'zh' | 'en',
  questionText: string,
  subject?: string | null,
  options?: PromptOptions,
  gradeSemester?: string | null
): string {
  const langInstruction = language === 'zh'
    ? "IMPORTANT: 解析必须使用简体中文。如果题目是英文，答案保持英文，但解析用中文。"
    : "Please ensure all text fields are in English.";

  const subjectHint = subject
    ? `本题学科：${subject}`
    : "请根据题目内容判断学科。";

  const template = options?.customTemplate || DEFAULT_REANSWER_TEMPLATE;

  return replaceVariables(template, {
    language_instruction: langInstruction,
    question_text: questionText,
    subject_hint: subjectHint,
    grade_instruction: generateGradeInstruction(gradeSemester),
    provider_hints: options?.providerHints || ''
  }).trim();
}

/**
 * 知识点标签自动生成提示词
 * 用于「添加错题」知识点框的 AI 生成按钮：从题目内容推断知识点标签，
 * 优先从标准知识点列表中选择，输出 <knowledge_points> XML 标签
 */
export const DEFAULT_KNOWLEDGE_TAGS_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位经验丰富的学科教师，任务是为一道题目标注知识点标签，用于错题本归档。

【题目信息 (QUESTION INFO)】
学科：{{subject}}
年级学期：{{grade_semester}}

【标准知识点列表 (STANDARD KNOWLEDGE POINTS)】
{{knowledge_points_list}}

【题目内容 (QUESTION)】
{{question_text}}

【答案内容 (ANSWER，可能为空)】
{{answer_text}}

【解析内容 (ANALYSIS，可能为空)】
{{analysis}}

【标注要求 (RULES)】
1. 优先从标准知识点列表中选择最匹配的标签；列表确实没有匹配项时，才给出列表之外但准确简洁的知识点。
2. 标注 1-8 个知识点，按相关程度从高到低排列；使用简体中文，每个知识点尽量简短（一般不超过 15 个字）。
3. 只标注题目实际考查的知识点，不要标注解题步骤或过宽的学科名。

【输出格式 (OUTPUT FORMAT)】
你的响应必须只有以下一行标签内容，不要包含其他任何文字或解释：
<knowledge_points>知识点1, 知识点2, 知识点3</knowledge_points>`;

export interface KnowledgeTagsPromptOptions {
  answerText?: string;
  analysis?: string;
  subject?: string;
  gradeSemester?: string;
  prefetchedTags?: string[];
  customTemplate?: string;
}

// 知识标签的科目 key（getTagsFromDB 使用）→ 提示词展示用中文名
const SUBJECT_KEY_LABELS: Record<string, string> = {
  math: '数学', physics: '物理', chemistry: '化学', biology: '生物',
  english: '英语', chinese: '语文', history: '历史', geography: '地理', politics: '政治',
};

export const getSubjectLabel = (key?: string): string | undefined =>
  key ? (SUBJECT_KEY_LABELS[key] || key) : undefined;

/**
 * 生成知识点标签提示词
 */
export function generateKnowledgeTagsPrompt(
  questionText: string,
  options?: KnowledgeTagsPromptOptions
): string {
  const template = options?.customTemplate?.trim() || DEFAULT_KNOWLEDGE_TAGS_TEMPLATE;

  return replaceVariables(template, {
    subject: options?.subject || '（未指定）',
    grade_semester: options?.gradeSemester || '（未指定）',
    knowledge_points_list: options?.prefetchedTags?.length
      ? options.prefetchedTags.map((tag) => `- ${tag}`).join('\n')
      : '（无标准列表，请根据题目内容自行给出准确的知识点）',
    question_text: questionText,
    answer_text: options?.answerText?.trim() || '（无）',
    analysis: options?.analysis?.trim() || '（无）',
  }).trim();
}

/**
 * 词汇 AI 例句生成提示词
 * 用于英语词汇本：为单词生成 3-5 条难度递进的例句；
 * 用户提供例句时，生成的例句贴近其语境
 */
export const DEFAULT_VOCAB_EXAMPLES_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位经验丰富的英语教师，任务是为英语学习者生成单词例句，用于词汇本学习。

【单词 (WORD)】
{{word}}

【用户参考例句 (USER SENTENCE，可能为空)】
{{user_sentence}}

【生成要求 (RULES)】
1. 生成 3-5 条例句，按难度从易到难排列，覆盖单词的主要词义和词性。
2. 每条例句必须自然、地道、语法正确，长度适中（8-20 个单词）。
3. 每条例句配简体中文翻译，翻译准确通顺。
4. 如果提供了用户参考例句，生成的例句应贴近其语境或主题。
5. 例句中的目标单词保持原形出现（用户例句中的形态除外）。

【输出格式 (OUTPUT FORMAT)】
你的响应必须严格遵循以下 XML 标签格式，不要输出其他任何文字：
<examples>
<example><en>例句1</en><zh>翻译1</zh></example>
<example><en>例句2</en><zh>翻译2</zh></example>
</examples>`;

export interface VocabExamplesPromptOptions {
  userSentence?: string;
  customTemplate?: string;
}

/**
 * 生成词汇例句提示词
 */
export function generateVocabExamplesPrompt(
  word: string,
  options?: VocabExamplesPromptOptions
): string {
  const template = options?.customTemplate?.trim() || DEFAULT_VOCAB_EXAMPLES_TEMPLATE;

  return replaceVariables(template, {
    word,
    user_sentence: options?.userSentence?.trim() || '（无）',
  }).trim();
}

/**
 * 知识库文档分类提示词
 * 上传 PDF 时判断文档类型（教材/教辅/练习题/试卷）与学科；
 * 学科必须从候选列表中逐字选择，无法判断时输出 null
 */
export const DEFAULT_CLASSIFY_DOCUMENT_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位熟悉中国中小学教学资料的教务助手，任务是根据文件名和文档内容片段，判断这份 PDF 文档属于什么学科和什么类型。

【文件名 (FILENAME)】
{{filename}}

【文档内容片段 (CONTENT EXCERPT，可能为空)】
{{text_excerpt}}

【候选学科列表 (CANDIDATE SUBJECTS)】
{{subject_names}}

【判断规则 (RULES)】
1. docType 只能是以下四个之一：
   - textbook 教材/课本
   - guide 教辅/辅导资料/总复习
   - exercise 练习题/习题集/作业
   - exam 试卷/真题/考试卷
2. subject 必须从「候选学科列表」中逐字复制一个名称；如果列表中都匹配不上，或无法判断，输出 null。
3. 综合文件名和内容片段判断；文件名通常含「数学」「期末」「试卷」等关键词，优先级最高。
4. 内容片段可能为空（扫描版 PDF），此时仅凭文件名判断。

【输出格式 (OUTPUT FORMAT)】
你的响应必须严格遵循以下 XML 标签格式，不要输出其他任何文字：
<result>
<docType>textbook|guide|exercise|exam 之一</docType>
<subject>候选学科列表中的名称或 null</subject>
</result>`;

/**
 * 生成文档分类提示词
 */
export function generateClassifyDocumentPrompt(
  filename: string,
  textExcerpt: string,
  subjectNames: string[]
): string {
  return replaceVariables(DEFAULT_CLASSIFY_DOCUMENT_TEMPLATE, {
    filename,
    text_excerpt: textExcerpt.trim() || '（无，仅凭文件名判断）',
    subject_names: subjectNames.length > 0 ? subjectNames.join('、') : '（空，subject 一律输出 null）',
  }).trim();
}

// ============================================================
// 数学试卷分析助手（exam-analysis）
// ============================================================

/**
 * 试卷分析指令模板（可在设置中覆盖：config.prompts.examAnalysis）
 * 变量：{{student_context}} 学生信息、{{wrong_items_context}} 错题记录、{{example_report}} few-shot 实例
 */
export const DEFAULT_EXAM_ANALYSIS_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位资深的中学数学试卷分析专家，兼具一线教学与考试评价经验。你的任务是根据教师版试卷（含题目、参考答案、解析与分值）以及学生的作答信息，产出一份专业、具体、可执行的个人试卷分析报告。

【输入说明 (INPUTS)】
1. 试卷图片（教师版）：完整题目、参考答案、解析、每题分值。这是评分的唯一标准。
2. 学生作答图片（可能提供）：学生的试卷/答题卡扫描，含手写作答。
3. 错题记录文本（可能提供）：从错题本按题目来源匹配的错题（含题号、题目、学生错误作答、错因分析、知识点）。表示这些题目学生已确认做错。
4. 学生基本信息：
{{student_context}}

【评分与统计规则 (SCORING RULES)】
1. 逐题判定得分：以教师版答案为标准。有学生作答图片时，按图片中的作答判分（部分正确的解答题给部分分）；没有作答图片时，错题记录中的题目计 0 分（或按解析判断可得部分分），其余题目计满分。
2. score 为总分，fullScore 为试卷满分；choiceScore/nonChoiceScore 分别统计选择类题型（如"32/40 (80%)"）与非选择类题型（如"38/60 (63%)"），无对应题型时输出空字符串。
3. 知识板块（knowledgeModules）：按试卷实际考查内容归类（如：直线与方程、圆与方程、椭圆、双曲线、抛物线、立体几何等），scorePct 为该板块得分率（0-100 整数）。
4. 难度分层（difficulty）：将题目分为基础题/中档题/难题三层，got/total 为该层得分与满分。
5. 学科素养（literacy 与 literacyDetails）：按数学核心素养（数学抽象、逻辑推理、数学建模、直观想象、数学运算、数据分析）映射每题考查素养与失分，scorePct 为该素养得分率，literacyDetails 给出 got/total。
6. 数值必须自洽：knowledgeModules、difficulty、literacyDetails 的 total 之和都应等于 fullScore（同一题会同时归入板块/难度/素养三个维度）；score 等于逐题得分之和。
7. 失分分析（lossAnalysis.items）：按失分根因聚合（如：运算细节失误、解题步骤缺失、概念理解偏差、数学抽象不足），不要逐题流水账。每项给出 title、lostPoints（该项共失几分）、questions（涉及题号，如"11·13"或"选7·选10"）、problem（具体到题目和步骤的问题描述）、improvement（针对性改进方法）。totalLost 为总失分，应等于 fullScore - score。
8. 学习建议（suggestions）：3-4 项，按优先级排序。每项含 title、practicePoint（练习要点：具体练习内容与数量）、selfCheck（自查标准：可检验的达成条件）。
9. examTips：3-6 条考前提醒短语（每条 8-14 字，如"运算分步写，结果代回检验"）。
10. 文风要求：整体情况（overall）为一段 100-150 字的诊断文字，先说掌握较好的板块，再说主要失分板块与集中失分原因，最后给出提升路径。所有文字用简体中文，具体、直接、针对本张试卷，禁止空话套话。

【错题记录】
{{wrong_items_context}}

【输出示例 (EXAMPLE OUTPUT)】
以下是一次优秀分析的完整 JSON 输出（仅作格式与深度示范，内容与本试卷无关，不得照抄数值）：
{{example_report}}

【输出格式 (OUTPUT FORMAT)】
分析完所有图片与记录后，你的响应必须是且仅是一个 JSON 对象（不要 markdown 代码围栏，不要任何解释文字），结构如下：
{
  "examName": string,                       // 试卷名称，从试卷标题提取
  "studentName": string,                    // 学生姓名，未知则为空字符串
  "classInfo": string,                      // 班级/学号等信息，未知则为空字符串
  "score": number,                          // 总得分
  "fullScore": number,                      // 试卷满分
  "choiceScore": string,                    // 选择类得分如 "32/40 (80%)"，无则为 ""
  "nonChoiceScore": string,                 // 非选择类得分如 "38/60 (63%)"，无则为 ""
  "overall": string,                        // 整体情况诊断段落
  "knowledgeModules": [{ "name": string, "scorePct": number }],
  "difficulty": [{ "level": string, "got": number, "total": number }],
  "literacy": [{ "name": string, "scorePct": number }],
  "literacyDetails": [{ "name": string, "got": number, "total": number }],
  "lossAnalysis": { "totalLost": number, "items": [{ "title": string, "lostPoints": number, "questions": string, "problem": string, "improvement": string }] },
  "suggestions": [{ "title": string, "practicePoint": string, "selfCheck": string }],
  "examTips": [string]
}`;

/**
 * few-shot 实例：人大附中高二上学期数学统练4 的完整分析
 * 内容转写自 data/数学试卷分析助手试卷分析例子/数学统练四的答题分析.pdf
 */
export const DEFAULT_EXAM_ANALYSIS_EXAMPLE = `{
  "examName": "人大附中高二上学期数学统练4",
  "studentName": "鲍冠澄",
  "classInfo": "高二17班 · 学号18",
  "score": 70,
  "fullScore": 100,
  "choiceScore": "32/40 (80%)",
  "nonChoiceScore": "38/60 (63%)",
  "overall": "直线与方程、立体几何掌握较好，但圆锥曲线是主要失分板块，尤其难题部分失分严重。失分集中在运算细节（如椭圆方程分母写错、漏除系数）和解题步骤不完整（如未验证特殊情况、未作答）。应优先抓圆锥曲线的标准解题流程和运算准确性，再逐步提升逻辑推理的严谨性。",
  "knowledgeModules": [
    { "name": "直线与方程", "scorePct": 100 },
    { "name": "立体几何", "scorePct": 100 },
    { "name": "直线与圆", "scorePct": 67 },
    { "name": "圆锥曲线", "scorePct": 58 }
  ],
  "difficulty": [
    { "level": "基础题", "got": 50, "total": 50 },
    { "level": "中档题", "got": 15, "total": 19 },
    { "level": "难题", "got": 5, "total": 31 }
  ],
  "literacy": [
    { "name": "数学运算", "scorePct": 71 },
    { "name": "直观想象", "scorePct": 100 },
    { "name": "逻辑推理", "scorePct": 71 },
    { "name": "数学抽象", "scorePct": 40 },
    { "name": "数学建模", "scorePct": 0 }
  ],
  "literacyDetails": [
    { "name": "数学运算", "got": 34, "total": 48 },
    { "name": "直观想象", "got": 14, "total": 14 },
    { "name": "逻辑推理", "got": 20, "total": 28 },
    { "name": "数学抽象", "got": 2, "total": 5 },
    { "name": "数学建模", "got": 0, "total": 5 }
  ],
  "lossAnalysis": {
    "totalLost": 30,
    "items": [
      {
        "title": "运算细节失误",
        "lostPoints": 10,
        "questions": "11·13",
        "problem": "椭圆方程分母计算错误（a²应为10却写成13），双曲线渐近线漏除以3，均因运算步骤不完整或未复查关键系数。",
        "improvement": "养成逐步分步计算习惯，每步标注依据，结果代回条件验证。"
      },
      {
        "title": "解题步骤缺失",
        "lostPoints": 9,
        "questions": "18(II)·18(III)",
        "problem": "18(II) 未验证直线水平或重合的特殊情形，且未将斜率之和为零整理为对称式代入韦达定理；18(III) 完全未作答，反映对称思维缺乏基础。",
        "improvement": "总结圆锥曲线中特殊情形验证和对称式构造的模板，并练习面积最值问题的常见解法。"
      },
      {
        "title": "概念理解偏差",
        "lostPoints": 8,
        "questions": "选7·选10",
        "problem": "选7未准确理解直线与半圆有两个交点的几何条件，选10对椭圆与双曲线几何性质的综合判断有误，均因概念理解不深或数形结合不足。",
        "improvement": "复习直线与圆位置关系的判定方法，强化椭圆、双曲线基本性质对比与数形结合训练。"
      },
      {
        "title": "数学抽象不足",
        "lostPoints": 3,
        "questions": "15",
        "problem": "对方程对应的曲线类型判断不全，且多选题漏选，说明对含根号方程的几何意义及化简过程不熟练。",
        "improvement": "练习将含根号方程通过平方转化为圆锥曲线标准方程，注意等价性讨论。"
      }
    ]
  },
  "suggestions": [
    {
      "title": "圆锥曲线运算",
      "practicePoint": "每天完成2道圆锥曲线标准方程求解题，要求写出每一步计算依据，并代回检验。",
      "selfCheck": "连续3次练习中方程求解完全正确，无系数错误。"
    },
    {
      "title": "解题步骤规范",
      "practicePoint": "针对第18题类型，整理特殊情形验证和对称式构造的步骤清单，完成3道同类题并对照评分标准自批。",
      "selfCheck": "步骤完整，特殊情形不遗漏，对称式整理正确。"
    },
    {
      "title": "概念辨析训练",
      "practicePoint": "重做选7、选10类型题，并补充5道直线与圆、椭圆双曲线性质的综合选择题。",
      "selfCheck": "选项正确率提升，能清晰解释每个选项的判定依据。"
    }
  ],
  "examTips": [
    "运算分步写，结果代回检验",
    "特殊情形先讨论，对称式再代入",
    "概念辨析多画图，数形结合"
  ]
}`;

export interface ExamAnalysisPromptOptions {
    studentContext?: string;
    wrongItemsContext?: string;
    customTemplate?: string;
    customExample?: string;
}

/**
 * 生成试卷分析提示词
 * @param options - 学生信息、错题记录与自定义模板/实例（可在设置中修改）
 */
export function generateExamAnalysisPrompt(options: ExamAnalysisPromptOptions = {}): string {
    const template = options.customTemplate?.trim() || DEFAULT_EXAM_ANALYSIS_TEMPLATE;
    return replaceVariables(template, {
        student_context: options.studentContext?.trim() || '（未提供学生姓名与班级信息）',
        wrong_items_context: options.wrongItemsContext?.trim() || '（未提供错题记录，请完全依据学生作答图片评分）',
        example_report: options.customExample?.trim() || DEFAULT_EXAM_ANALYSIS_EXAMPLE,
    }).trim();
}

/**
 * 错题分析指令模板（可在设置中覆盖：config.prompts.wrongQuestionAnalysis）
 * 变量：{{student_context}} 学生信息、{{wrong_items_context}} 错题清单、{{example_report}} few-shot 实例
 */
export const DEFAULT_WRONG_QUESTION_ANALYSIS_TEMPLATE = `【角色与核心任务 (ROLE AND CORE TASK)】
你是一位资深的中学数学学习诊断专家，兼具一线教学与学情分析经验。你的任务是综合错题本中多个题目来源的全部错题记录（含学生错误作答、错因分析与正确解析，可能附题目/作答图片），产出一份专业、具体、可执行的个人错题分析报告，帮助学生定位薄弱板块与深层错因。

【输入说明 (INPUTS)】
1. 错题清单文本（JSON 数组）：每条含 source（题目来源）、questionNumber（题号）、questionText（题目）、wrongAnswerText（学生错误作答）、mistakeAnalysis（教师/系统错因分析）、analysis（正确解析）、knowledgePoints（知识点）、chapterPath（知识点在教材中的章节路径，如"高二上 / 第2章 圆锥曲线 / 2.1 椭圆"，用于定位教材进度）。
2. 错题图片（可能提供）：按清单顺序排列，每题可能附题目原图与学生作答图，用于补充文字无法表达的几何图形、函数图像与书写细节。
3. 学生基本信息：
{{student_context}}

【分析规则 (ANALYSIS RULES)】
1. reportType 固定输出 "wrongQuestions"；totalQuestions 为清单中错题总数。
2. 知识板块（knowledgeModules）：按错题的知识点归类（相近知识点可合并），scorePct 为该板块掌握度估算（0-100 整数）：错题越多、错误越深层（概念层 > 运算层），掌握度越低；未出现在清单中的板块不要输出。
3. difficulty 输出空数组（错题分析无卷面难度分账）。
4. 学科素养（literacy）：估算各核心素养的短板程度，scorePct 越低表示该素养越薄弱（依据错题在这些素养上的分布与错误深度）；literacyDetails 输出空数组。
5. 数值必须自洽：lossAnalysis.items 各项 lostPoints（该项涉及的错题数）之和应等于 totalQuestions；totalLost 即 totalQuestions。
6. 失分分析（lossAnalysis.items）：按错因根因聚合（如：运算细节失误、概念理解偏差、数形结合不足、解题步骤不完整、综合方法缺失），不要逐题流水账。每项给出 title、lostPoints（涉及题数）、questions（题号，跨来源时加来源前缀区分，如"统练四 11·周测三 17"）、problem（具体到题目和步骤的问题描述）、improvement（针对性改进方法）。
7. 学习建议（suggestions）：3-4 项，按优先级排序。每项含 title、practicePoint（练习要点：具体练习内容与数量）、selfCheck（自查标准：可检验的达成条件）。
8. examTips：3-6 条提醒短语（每条 8-14 字，针对本次暴露的薄弱习惯）。
9. 文风要求：overall 为一段 100-150 字的诊断文字，先概括错题反映的整体掌握状况与主要薄弱板块，再指出最集中的错因与素养短板，最后给出提升路径。所有文字用简体中文，具体、直接、针对这批错题，禁止空话套话。

【错题清单】
{{wrong_items_context}}

【输出示例 (EXAMPLE OUTPUT)】
以下是一次优秀分析的完整 JSON 输出（仅作格式与深度示范，内容与本批错题无关，不得照抄数值）：
{{example_report}}

【输出格式 (OUTPUT FORMAT)】
分析完所有错题记录与图片后，你的响应必须是且仅是一个 JSON 对象（不要 markdown 代码围栏，不要任何解释文字），结构如下：
{
  "examName": string,                       // 报告标题，格式如"错题分析：来源A、来源B"
  "studentName": string,                    // 学生姓名，未知则为空字符串
  "classInfo": string,                      // 班级/学号等信息，未知则为空字符串
  "reportType": "wrongQuestions",           // 固定值
  "totalQuestions": number,                 // 错题总数
  "overall": string,                        // 整体情况诊断段落
  "knowledgeModules": [{ "name": string, "scorePct": number }],
  "difficulty": [],
  "literacy": [{ "name": string, "scorePct": number }],
  "literacyDetails": [],
  "lossAnalysis": { "totalLost": number, "items": [{ "title": string, "lostPoints": number, "questions": string, "problem": string, "improvement": string }] },
  "suggestions": [{ "title": string, "practicePoint": string, "selfCheck": string }],
  "examTips": [string]
}`;

/**
 * few-shot 实例：由统练四失分点改写的错题分析示例（2 个来源共 8 道错题）
 */
export const DEFAULT_WRONG_QUESTION_ANALYSIS_EXAMPLE = `{
  "examName": "错题分析：高二上数学统练四、周测三",
  "studentName": "鲍冠澄",
  "classInfo": "高二17班 · 学号18",
  "reportType": "wrongQuestions",
  "totalQuestions": 8,
  "overall": "两份练习共8道错题，集中在圆锥曲线与直线与圆板块，立体几何基本掌握。最突出的错因是运算细节（分母系数处理、分式方程化简）和概念理解偏差（短轴长与半轴混淆、曲线几何限制遗漏），综合题上设线—联立—韦达的流程还不完整。应优先巩固圆锥曲线基本量的概念辨析和运算规范性，再完整演练解析几何大题流程。",
  "knowledgeModules": [
    { "name": "直线与圆", "scorePct": 55 },
    { "name": "椭圆", "scorePct": 60 },
    { "name": "双曲线", "scorePct": 40 },
    { "name": "圆锥曲线综合", "scorePct": 30 }
  ],
  "difficulty": [],
  "literacy": [
    { "name": "数学运算", "scorePct": 45 },
    { "name": "直观想象", "scorePct": 70 },
    { "name": "逻辑推理", "scorePct": 50 },
    { "name": "数学抽象", "scorePct": 35 },
    { "name": "数学建模", "scorePct": 25 }
  ],
  "literacyDetails": [],
  "lossAnalysis": {
    "totalLost": 8,
    "items": [
      {
        "title": "运算细节失误",
        "lostPoints": 3,
        "questions": "统练四 11·13·周测三 17",
        "problem": "统练四第11题将短轴长为2误当半轴b=2，写出x²/13+y²/4=1（正确为x²/10+y²=1）；第13题由4/a²−4/(9a²)=1解a²时漏掉分母9写成32；周测三第17题分式方程通分后未约分化简，最终结果带繁分式。",
        "improvement": "养成逐步分步计算习惯，每步标注依据，分式方程先约分再通分，结果代回原条件验证。"
      },
      {
        "title": "概念理解与数形结合不足",
        "lostPoints": 3,
        "questions": "统练四 选7·选10·周测三 选8",
        "problem": "选7忽视曲线x=√(1-y²)仅表示右半圆（x≥0）的几何限制，斜率范围判断错误；选10对椭圆与双曲线共焦点条件下e₁、e₂的倒数关系未建立图形直观；周测三选8把直线与圆交点个数问题当代数题硬算，未先画草图定参数。",
        "improvement": "复习圆锥曲线定义与基本量对比，遇到含根号方程先写等价条件（x≥0），交点与参数范围问题先画图再列式。"
      },
      {
        "title": "综合题方法与步骤不完整",
        "lostPoints": 2,
        "questions": "统练四 15·18(II)·18(III)",
        "problem": "第15题多选漏验结论③（面积最大值为6）只得2分；18(II)已列出y₁(x₂−m)+y₂(x₁−m)=0，但未将韦达定理代入解出m，止步中途；18(III)完全未作答，面积最值的设线—联立—韦达—求最值流程没有搭建起来。",
        "improvement": "多选逐项验证不留死角；限时完成3道设线—韦达—求最值的完整解析几何大题，强制写到最值为止。"
      }
    ]
  },
  "suggestions": [
    {
      "title": "圆锥曲线基本量辨析",
      "practicePoint": "整理椭圆与双曲线中a、b、c、长轴、短轴、焦距对照表，完成5道由轴长/焦点条件求标准方程的填空题。",
      "selfCheck": "连续3道题能口头说出每个量的来源与单位，无轴长/半轴混淆。"
    },
    {
      "title": "解析几何大题完整流程",
      "practicePoint": "针对第18题类型，限时25分钟完成3道'设线—联立—韦达—求最值'大题，对照评分标准自批。",
      "selfCheck": "每题六个步骤齐全，答案与参考答案一致，无中途放弃。"
    },
    {
      "title": "运算规范性训练",
      "practicePoint": "每天4道分式方程与系数化简题，要求逐步写依据并代回检验，持续一周。",
      "selfCheck": "一周后无漏除系数、无繁分式残留，化简题全对。"
    }
  ],
  "examTips": [
    "轴长半轴先分清，基本量写依据",
    "含根号方程写条件，先画图再列式",
    "多选逐项验证，不留死角",
    "大题写到最值，不留空白"
  ]
}`;

export interface WrongQuestionAnalysisPromptOptions {
    studentContext?: string;
    wrongItemsContext?: string;
    customTemplate?: string;
    customExample?: string;
}

/**
 * 生成错题分析提示词
 * @param options - 学生信息、错题清单与自定义模板/实例（可在设置中修改）
 */
export function generateWrongQuestionAnalysisPrompt(options: WrongQuestionAnalysisPromptOptions = {}): string {
    const template = options.customTemplate?.trim() || DEFAULT_WRONG_QUESTION_ANALYSIS_TEMPLATE;
    return replaceVariables(template, {
        student_context: options.studentContext?.trim() || '（未提供学生姓名与班级信息）',
        wrong_items_context: options.wrongItemsContext?.trim() || '（未提供错题清单）',
        example_report: options.customExample?.trim() || DEFAULT_WRONG_QUESTION_ANALYSIS_EXAMPLE,
    }).trim();
}
