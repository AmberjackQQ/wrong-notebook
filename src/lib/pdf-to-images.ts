// 客户端：把试卷文件（图片或 PDF）转为 AI 可用的 base64 图片
// PDF 用 pdfjs-dist 逐页渲染到 canvas 再导出 JPEG；图片直接读原始分辨率
export interface ExamImagePayload {
    data: string; // base64，不含 data: 前缀
    mimeType: string;
}

const MAX_SIDE = 2200; // 长边上限，控制请求体积同时保证文字可读
const JPEG_QUALITY = 0.85;

// pdfjs-dist 6 依赖 ES2025 Map/WeakMap upsert 提案，稳定版浏览器（Chromium 143 及以下）尚未支持，这里补齐
// WeakMap 版：键必须是对象，否则 getOrInsertComputed 应抛 TypeError（与提案一致）
type UpsertProto = {
    getOrInsert(key: unknown, value: unknown): unknown;
    getOrInsertComputed(key: unknown, callback: (key: unknown) => unknown): unknown;
} & Pick<Map<unknown, unknown>, 'has' | 'get' | 'set'>;
function patchUpsert(proto: object) {
    const p = proto as unknown as UpsertProto;
    if (typeof p.getOrInsert !== 'function') {
        p.getOrInsert = function (key, value) {
            if (!this.has(key)) this.set(key, value);
            return this.get(key);
        };
    }
    if (typeof p.getOrInsertComputed !== 'function') {
        p.getOrInsertComputed = function (key, callback) {
            if (!this.has(key)) this.set(key, callback(key));
            return this.get(key);
        };
    }
}
patchUpsert(Map.prototype);
patchUpsert(WeakMap.prototype);

async function readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('文件读取失败'));
        reader.readAsDataURL(file);
    });
}

// 大图降采样；小图原样返回 base64
async function imageFileToPayload(file: File): Promise<ExamImagePayload> {
    const dataUrl = await readAsDataUrl(file);
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('图片解析失败'));
        img.src = dataUrl;
    });

    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (longest <= MAX_SIDE) {
        const base64 = dataUrl.split(',')[1] || '';
        const mimeType = file.type || 'image/jpeg';
        if (base64) return { data: base64, mimeType };
    }

    const scale = MAX_SIDE / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建画布');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return { data: out.split(',')[1] || '', mimeType: 'image/jpeg' };
}

async function pdfFileToPayloads(file: File): Promise<ExamImagePayload[]> {
    const pdfjs = await import('pdfjs-dist');
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
        ).toString();
    }

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    const doc = await loadingTask.promise;
    const payloads: ExamImagePayload[] = [];

    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
        const page = await doc.getPage(pageNo);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(4, Math.max(1, MAX_SIDE / Math.max(base.width, base.height)));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('无法创建画布');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        payloads.push({ data: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
        page.cleanup();
    }
    await loadingTask.destroy();
    return payloads;
}

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/**
 * 把一批用户选择的文件（图片/PDF 混合）转换为按序排列的图片 payload
 * PDF 文件的页间顺序保持页码顺序；返回结果按文件传入顺序拼接
 */
export async function filesToExamImages(files: File[]): Promise<ExamImagePayload[]> {
    const out: ExamImagePayload[] = [];
    for (const file of files) {
        if (isPdf(file)) {
            out.push(...(await pdfFileToPayloads(file)));
        } else if (file.type.startsWith('image/')) {
            out.push(await imageFileToPayload(file));
        } else {
            throw new Error(`不支持的文件类型：${file.name}`);
        }
    }
    return out;
}
