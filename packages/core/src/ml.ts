import * as ort from "onnxruntime-node";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { FeatureVector } from "./decision.js";

export type MlPrediction = {
  willBeDryIn6h: 0 | 1;
  probability: number;
};

export type MlFeatureInput = {
  feature: FeatureVector;
  neighborTheta: number;
  thetaTrend: number;
  daysSinceRain: number;
  et0Mm: number;
  rootDepthMm: number;
};

let cachedSession: ort.InferenceSession | null = null;

function findModel(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    const candidate = join(dir, "packages", "ml", "model.onnx");
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function modelPath(p?: string): string {
  if (p) return p;
  const found = findModel(process.cwd());
  if (found) return found;
  return join(process.cwd(), "packages", "ml", "model.onnx");
}

export function modelExists(p?: string): boolean {
  return existsSync(modelPath(p));
}

export async function loadModel(p?: string): Promise<ort.InferenceSession> {
  if (cachedSession) return cachedSession;
  const path = modelPath(p);
  if (!existsSync(path)) {
    throw new Error("model.onnx not found at " + path + " — run `valavayal ml train` first");
  }
  cachedSession = await ort.InferenceSession.create(path);
  return cachedSession;
}

export async function predictBatchWillBeDryIn6h(
  inputs: MlFeatureInput[],
): Promise<MlPrediction[]> {
  if (inputs.length === 0) return [];
  const session = await loadModel();
  const n = inputs.length;
  const featCount = 11;
  const flat = new Float32Array(n * featCount);

  for (let i = 0; i < n; i++) {
    const inp = inputs[i]!;
    const f = inp.feature;
    const off = i * featCount;
    flat[off + 0] = inp.neighborTheta;
    flat[off + 1] = inp.thetaTrend;
    flat[off + 2] = inp.daysSinceRain;
    flat[off + 3] = f.fieldCapacity;
    flat[off + 4] = f.wiltingPoint;
    flat[off + 5] = f.soilVolumeM3;
    flat[off + 6] = f.npkN;
    flat[off + 7] = f.npkP;
    flat[off + 8] = f.npkK;
    flat[off + 9] = inp.et0Mm;
    flat[off + 10] = inp.rootDepthMm;
  }

  const tensor = new ort.Tensor("float32", flat, [n, featCount]);
  const feeds: Record<string, ort.Tensor> = {};
  feeds[session.inputNames[0]!] = tensor;
  const out = await session.run(feeds);

  const labelOut = out[session.outputNames[0]!]!;
  const labelData = labelOut.data as ArrayLike<number>;

  const probName = session.outputNames.find((nm) => nm.includes("prob"));
  const probOut = probName ? out[probName] : undefined;
  const probData = probOut ? (probOut.data as Float32Array) : null;
  const probDims = probOut ? probOut.dims : null;
  const stride = probDims && probDims.length >= 2 ? Number(probDims[1]) : 1;

  const results: MlPrediction[] = [];
  for (let i = 0; i < n; i++) {
    let probability = 0;
    if (probData) {
      const idx = stride > 1 ? i * stride + (stride - 1) : i;
      probability = probData[idx] ?? 0;
    }
    let label: 0 | 1 = Number(labelData[i]) === 1 ? 1 : 0;
    if (probData) label = probability >= 0.5 ? 1 : 0;
    results.push({ willBeDryIn6h: label, probability });
  }
  return results;
}

export async function predictWillBeDryIn6h(input: MlFeatureInput): Promise<MlPrediction> {
  const batch = await predictBatchWillBeDryIn6h([input]);
  return batch[0]!;
}