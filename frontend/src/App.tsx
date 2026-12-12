import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowRight, Plus, RotateCcw, X, ZoomIn } from "lucide-react";

import { BackgroundBeams } from "./components/ui/BackgroundBeams";
import { PointerHighlight } from "./components/ui/PointerHighlight";
import { LayoutTextFlip } from "./components/ui/LayoutTextFlip";
import { ImagesBadge } from "./components/ui/ImagesBadge";
import { PixelPromptButton } from "./components/ui/PixelPromptButton";
import { SeamCarvingMotionLoader } from "./components/ui/MotionGrid";
import { MaskCanvas, type BrushMode } from "./components/ui/MaskCanvas";
import { ImageLoupe } from "./components/ui/ImageLoupe";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  CarouselDots,
} from "./components/ui/Carousel";
import {
  AnimateIcon,
  AnimatedArrowUpRight,
  AnimatedDownload,
  AnimatedImagePlus,
  AnimatedLayers,
  AnimatedMoon,
  AnimatedSlidersHorizontal,
  AnimatedSparkles,
  AnimatedSun,
  AnimatedZap,
} from "./components/ui/AnimatedIcons";
import { GoogleGeminiEffect } from "./components/ui/GoogleGeminiEffect";
import { prepareImageForCarving, validateImageFile } from "./lib/imageUtils";
import { cn } from "./lib/utils";

const API_BASE = import.meta.env.VITE_API_URL || "";

const SAMPLE_IMAGES = [
  { src: "/samples/building.png", label: "building.png" },
  { src: "/samples/panda.jpg", label: "panda.jpg" },
  { src: "/samples/whale.jpg", label: "whale.jpg" },
];

interface CarveResult {
  filename: string;
  original_dimensions: { width: number; height: number };
  carved_dimensions: { width: number; height: number };
  seams_removed: { total: number; vertical: number; horizontal: number };
  energy_mode?: "backward" | "forward";
  processing_time_ms: number;
  carved_image_base64: string;
  energy_map_base64?: string;
  dp_table_image_base64?: string;
  dp_annotated_image_base64?: string;
  seam_overlay_base64?: string;
  first_step_costs?: {
    vertical: number;
    horizontal: number;
    chosen: string;
  };
}

interface BatchItem {
  id: string;
  file: File;
  previewUrl: string;
  status: "queued" | "processing" | "done" | "error";
  result?: CarveResult;
  error?: string;
}

type EnergyMode = "backward" | "forward";
type ViewMode =
  | "slider"
  | "side-by-side"
  | "carved"
  | "seam-path"
  | "energy"
  | "dp-table"
  | "dp-matrix";

const CAROUSEL_MODES: { id: ViewMode; label: string }[] = [
  { id: "slider", label: "Split Compare" },
  { id: "side-by-side", label: "Side by Side" },
  { id: "carved", label: "Carved" },
  { id: "seam-path", label: "Seam Path" },
  { id: "energy", label: "Energy Map" },
  { id: "dp-table", label: "DP Table" },
  { id: "dp-matrix", label: "DP Matrix" },
];

function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 400, height: 300 });
    img.src = url;
  });
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const exportMaskRef = useRef<() => Promise<Blob | null>>(async () => null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("/samples/building.png");
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);

  const [nSeams, setNSeams] = useState<number>(25);
  const [energyMode, setEnergyMode] = useState<EnergyMode>("backward");
  const [includeEnergyMap, setIncludeEnergyMap] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>("slider");
  const [sliderPos, setSliderPos] = useState<number>(50);

  /* Mask Brush & Loupe States */
  const [brushMode, setBrushMode] = useState<BrushMode>("off");
  const [brushSize, setBrushSize] = useState<number>(16);
  const [hasMask, setHasMask] = useState<boolean>(false);
  const [loupeEnabled, setLoupeEnabled] = useState<boolean>(false);
  const [loupeSize, setLoupeSize] = useState<number>(64);
  const [showLoupePreview, setShowLoupePreview] = useState<boolean>(false);
  const loupePreviewTimerRef = useRef<number | null>(null);
  const [expandedResult, setExpandedResult] = useState<boolean>(false);

  const triggerLoupePreview = () => {
    setShowLoupePreview(true);
    if (loupePreviewTimerRef.current !== null) {
      window.clearTimeout(loupePreviewTimerRef.current);
    }
    loupePreviewTimerRef.current = window.setTimeout(() => setShowLoupePreview(false), 900);
  };

  /* Batch Processing Queue */
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);

  /* Theme State (Dark default, Effect.Labs fx-0705 circular wipe) */
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("seamcraft-theme");
    return saved === "light" || saved === "dark" ? saved : "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("seamcraft-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const nextTheme = theme === "light" ? "dark" : "light";
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const root = document.documentElement;
      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-r", `${endRadius}px`);

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> };
      };

      if (docWithTransition.startViewTransition) {
        docWithTransition.startViewTransition(() => {
          flushSync(() => {
            setTheme(nextTheme);
            root.setAttribute("data-theme", nextTheme);
          });
        });
      } else {
        setTheme(nextTheme);
      }
    },
    [theme]
  );

  /* Processing & Live SSE Progress */
  const [status, setStatus] = useState<"idle" | "processing" | "done" | "error">("idle");
  const [statusText, setStatusText] = useState<string>("Engine Ready");
  const [liveProgress, setLiveProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CarveResult | null>(null);

  const handleMaskChange = useCallback(
    (active: boolean, exporter: () => Promise<Blob | null>) => {
      setHasMask(active);
      exportMaskRef.current = exporter;
    },
    []
  );

  const loadSampleFile = useCallback(async (src: string, label: string) => {
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const file = new File([blob], label, { type: blob.type || "image/jpeg" });
      setBatchItems((prev) => {
        prev.forEach((b) => {
          if (b.previewUrl.startsWith("blob:")) URL.revokeObjectURL(b.previewUrl);
        });
        return [];
      });
      setActiveBatchId(null);
      setSelectedFile(file);
      setPreviewUrl(src);
      setResult(null);
      setErrorMsg(null);
      setLiveProgress(null);
      setStatus("idle");
      setStatusText("Sample Loaded");
    } catch {
      setStatusText("Sample Error");
    }
  }, []);

  useEffect(() => {
    loadSampleFile("/samples/building.png", "building.png");
    fetch(`${API_BASE}/api/health`).catch(() => {});
  }, [loadSampleFile]);

  useEffect(() => {
    if (!previewUrl) return;
    const img = new Image();
    img.onload = () => {
      setImageDims({ width: img.naturalWidth, height: img.naturalHeight });
      const safeMax = Math.max(1, Math.min(img.naturalWidth, img.naturalHeight) - 1);
      setNSeams((prev) => Math.min(prev, safeMax));
    };
    img.src = previewUrl;
  }, [previewUrl]);

  const maxSeams = useMemo(() => {
    if (!imageDims) return 100;
    return Math.max(1, Math.min(imageDims.width, imageDims.height, 150) - 1);
  }, [imageDims]);

  const handleFilesSelected = async (fileList: FileList | null | undefined) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    if (files.length === 1) {
      const file = files[0];
      const validationError = validateImageFile(file);
      if (validationError) {
        setErrorMsg(validationError);
        setStatus("error");
        setStatusText("Invalid File");
        return;
      }

      const preparedFile = await prepareImageForCarving(file);
      if (previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
      setBatchItems((prev) => {
        prev.forEach((b) => {
          if (b.previewUrl.startsWith("blob:")) URL.revokeObjectURL(b.previewUrl);
        });
        return [];
      });
      setActiveBatchId(null);
      setSelectedFile(preparedFile);
      setPreviewUrl(URL.createObjectURL(preparedFile));
      setResult(null);
      setErrorMsg(null);
      setLiveProgress(null);
      setStatus("idle");
      setStatusText("Image Ready");
      return;
    }

    // Batch mode for 2+ files
    const validItems: BatchItem[] = [];
    for (const file of files) {
      if (validateImageFile(file)) continue;
      const prepared = await prepareImageForCarving(file);
      validItems.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: prepared,
        previewUrl: URL.createObjectURL(prepared),
        status: "queued",
      });
    }

    if (validItems.length === 0) {
      setErrorMsg("No valid PNG/JPG/WebP images under 15 MB were found.");
      setStatus("error");
      return;
    }

    setBatchItems((prev) => {
      prev.forEach((b) => {
        if (b.previewUrl.startsWith("blob:")) URL.revokeObjectURL(b.previewUrl);
      });
      return validItems;
    });
    setActiveBatchId(validItems[0].id);
    setSelectedFile(validItems[0].file);
    setPreviewUrl(validItems[0].previewUrl);
    setResult(null);
    setErrorMsg(null);
    setLiveProgress(null);
    setStatus("idle");
    setStatusText(`Batch Ready (${validItems.length} images)`);
  };

  const runBatchCarve = useCallback(async () => {
    setStatus("processing");
    setErrorMsg(null);
    setLiveProgress(0);

    const updated = [...batchItems];
    for (let idx = 0; idx < updated.length; idx++) {
      const item = updated[idx];
      updated[idx] = { ...item, status: "processing", error: undefined };
      setBatchItems([...updated]);
      setActiveBatchId(item.id);
      setSelectedFile(item.file);
      setPreviewUrl(item.previewUrl);
      setStatusText(`Batch ${idx + 1}/${updated.length}: ${item.file.name}`);

      try {
        const dims = await getImageDimensions(item.previewUrl);
        const safeSeams = Math.max(1, Math.min(nSeams, Math.min(dims.width, dims.height) - 1));

        const formData = new FormData();
        formData.append("file", item.file);
        formData.append("n_seams", String(safeSeams));
        formData.append("include_energy_map", String(includeEnergyMap));
        formData.append("energy_mode", energyMode);

        const response = await fetch(`${API_BASE}/api/carve`, {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || data.error || "Carving failed");
        }

        updated[idx] = { ...updated[idx], status: "done", result: data };
        setResult(data);
        setViewMode("slider");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed";
        updated[idx] = { ...updated[idx], status: "error", error: msg };
      }

      setBatchItems([...updated]);
      setLiveProgress(Math.round(((idx + 1) / updated.length) * 100));
    }

    setStatus("done");
    setStatusText(`Batch Complete (${updated.filter((b) => b.status === "done").length}/${updated.length})`);
  }, [batchItems, nSeams, includeEnergyMap, energyMode]);

  const handleCarve = useCallback(async () => {
    if (batchItems.length > 1) {
      await runBatchCarve();
      return;
    }
    if (!selectedFile) return;

    setStatus("processing");
    setLiveProgress(0);
    setStatusText("Carving Seams...");
    setErrorMsg(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 90000);
    const wakeupHintId = window.setTimeout(() => {
      setStatusText((prev) =>
        prev === "Carving Seams..." ? "Waking engine & carving seams..." : prev
      );
    }, 4000);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("n_seams", String(nSeams));
      formData.append("include_energy_map", String(includeEnergyMap));
      formData.append("energy_mode", energyMode);

      if (hasMask) {
        const maskBlob = await exportMaskRef.current();
        if (maskBlob) {
          formData.append("mask", maskBlob, "mask.png");
        }
      }

      const response = await fetch(`${API_BASE}/api/carve-stream`, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || errData.error || "Carving request failed");
      }

      if (!response.body) {
        throw new Error("Streaming response unavailable");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalPayload: CarveResult | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const evt = JSON.parse(jsonStr);
          if (evt.type === "progress") {
            const pct = Math.round((evt.step / evt.total) * 100);
            setLiveProgress(pct);
            setStatusText(`Seam ${evt.step}/${evt.total} (${evt.direction})`);
          } else if (evt.type === "done") {
            finalPayload = evt.result;
          } else if (evt.type === "error") {
            throw new Error(evt.detail || "Stream carving failed");
          }
        }
      }

      if (!finalPayload) {
        throw new Error("Stream closed before returning result");
      }

      setLiveProgress(100);
      setResult(finalPayload);
      setStatus("done");
      setStatusText("Carve Complete");
      setViewMode("slider");
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      const message = isAbort
        ? "Request timed out while waking the server. Please try again."
        : err instanceof Error
        ? err.message
        : "Unknown error";
      setStatus("error");
      setLiveProgress(null);
      setStatusText("Carve Failed");
      setErrorMsg(message);
    } finally {
      window.clearTimeout(timeoutId);
      window.clearTimeout(wakeupHintId);
    }
  }, [batchItems.length, runBatchCarve, selectedFile, nSeams, includeEnergyMap, energyMode, hasMask]);

  const carvedSrc = result
    ? `data:image/png;base64,${result.carved_image_base64}`
    : null;
  const energySrc = result?.energy_map_base64
    ? `data:image/png;base64,${result.energy_map_base64}`
    : null;
  const dpTableSrc = result?.dp_table_image_base64
    ? `data:image/png;base64,${result.dp_table_image_base64}`
    : null;
  const dpAnnotatedSrc = result?.dp_annotated_image_base64
    ? `data:image/png;base64,${result.dp_annotated_image_base64}`
    : null;
  const seamOverlaySrc = result?.seam_overlay_base64
    ? `data:image/png;base64,${result.seam_overlay_base64}`
    : null;

  const availableModes = useMemo(() => {
    return CAROUSEL_MODES.filter((m) => {
      if (m.id === "seam-path") return Boolean(seamOverlaySrc);
      if (m.id === "energy") return Boolean(energySrc);
      if (m.id === "dp-table") return Boolean(dpTableSrc);
      if (m.id === "dp-matrix") return Boolean(dpAnnotatedSrc);
      return true;
    });
  }, [seamOverlaySrc, energySrc, dpTableSrc, dpAnnotatedSrc]);

  const activeSlideIndex = useMemo(() => {
    const idx = availableModes.findIndex((m) => m.id === viewMode);
    return idx >= 0 ? idx : 0;
  }, [availableModes, viewMode]);

  useEffect(() => {
    if (!availableModes.some((m) => m.id === viewMode)) {
      setViewMode("slider");
    }
  }, [availableModes, viewMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && expandedResult) {
        e.preventDefault();
        setExpandedResult(false);
        return;
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement
      ) {
        return;
      }

      if (e.key === "Enter" && !expandedResult && selectedFile && status !== "processing") {
        e.preventDefault();
        handleCarve();
        return;
      }

      if (carvedSrc && availableModes.length > 1) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          const nextIdx = (activeSlideIndex + 1) % availableModes.length;
          setViewMode(availableModes[nextIdx].id);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const prevIdx = (activeSlideIndex - 1 + availableModes.length) % availableModes.length;
          setViewMode(availableModes[prevIdx].id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFile, status, handleCarve, carvedSrc, availableModes, activeSlideIndex, expandedResult]);

  const zipBundleThumbnails = useMemo(() => {
    if (!result || !carvedSrc) return [];
    const items = [{ src: carvedSrc, label: "Carved Output" }];
    if (energySrc) {
      items.push({ src: energySrc, label: "Energy Map" });
    }
    items.push({ src: previewUrl, label: "Original Input" });
    return items;
  }, [result, carvedSrc, energySrc, previewUrl]);

  const handleDownloadPng = () => {
    if (!carvedSrc || !result) return;
    const link = document.createElement("a");
    link.href = carvedSrc;
    link.download = `carved-${result.filename.replace(/\.[^.]+$/, "")}.png`;
    link.click();
  };

  const handleDownloadZip = async () => {
    if (!result) return;
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const baseName = result.filename.replace(/\.[^.]+$/, "");

    zip.file(`carved_${baseName}.png`, result.carved_image_base64, { base64: true });
    if (result.energy_map_base64) {
      zip.file(`energy_map_${baseName}.png`, result.energy_map_base64, { base64: true });
    }
    if (result.dp_table_image_base64) {
      zip.file(`dp_table_${baseName}.png`, result.dp_table_image_base64, { base64: true });
    }
    if (result.dp_annotated_image_base64) {
      zip.file(`dp_matrix_${baseName}.png`, result.dp_annotated_image_base64, { base64: true });
    }
    if (result.seam_overlay_base64) {
      zip.file(`seam_overlay_${baseName}.png`, result.seam_overlay_base64, { base64: true });
    }
    if (selectedFile) {
      zip.file(`original_${result.filename}`, selectedFile);
    }

    const report = {
      filename: result.filename,
      original_dimensions: result.original_dimensions,
      carved_dimensions: result.carved_dimensions,
      seams_removed: result.seams_removed,
      energy_mode: result.energy_mode || energyMode,
      processing_time_ms: result.processing_time_ms,
      generated_at: new Date().toISOString(),
    };
    zip.file("seam_report.json", JSON.stringify(report, null, 2));

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `seamcraft_${baseName}_bundle.zip`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBatchZip = async () => {
    const completedItems = batchItems.filter((item) => item.status === "done" && item.result);
    if (completedItems.length === 0) return;

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();

    completedItems.forEach((item, i) => {
      if (!item.result) return;
      const baseName = item.result.filename.replace(/\.[^.]+$/, "");
      const folder = zip.folder(`${i + 1}_${baseName}`) ?? zip;
      folder.file(`carved_${baseName}.png`, item.result.carved_image_base64, { base64: true });
      if (item.result.energy_map_base64) {
        folder.file(`energy_map_${baseName}.png`, item.result.energy_map_base64, { base64: true });
      }
      if (item.result.dp_table_image_base64) {
        folder.file(`dp_table_${baseName}.png`, item.result.dp_table_image_base64, { base64: true });
      }
      if (item.result.seam_overlay_base64) {
        folder.file(`seam_overlay_${baseName}.png`, item.result.seam_overlay_base64, { base64: true });
      }
    });

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `seamcraft_batch_${completedItems.length}_images.zip`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const batchCompletedCount = batchItems.filter((b) => b.status === "done").length;

  return (
    <div className="relative min-h-screen bg-[var(--bg-body)] text-[var(--text-secondary)]">
      <BackgroundBeams active={status === "processing"} isDark={theme === "dark"} />

      {/* 3D-Discovery.fr Swiss-Grid Fixed Navigation Bar */}
      <header className="sg-header">
        <div className="sg-header-container">
          <div className="sg-header-inner">
            <a
              href="#"
              className="flex items-center gap-3 border-r border-[var(--border-grid)] px-4 transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <AnimateIcon animateOnHover>
                <span className="flex h-7 w-7 items-center justify-center bg-[var(--text-primary)] text-[var(--text-inverse)]">
                  <AnimatedLayers className="h-3.5 w-3.5" />
                </span>
              </AnimateIcon>
              <span className="font-display text-sm font-semibold uppercase tracking-tight text-[var(--text-primary)]">
                SeamCraft
              </span>
            </a>

            <nav aria-label="Primary navigation" className="hidden items-stretch md:flex">
              <a href="#studio" className="sg-nav-link border-l border-[var(--border-grid)]">
                <span className="sg-nav-link-text">Studio</span>
              </a>
              <a href="#viewport" className="sg-nav-link">
                <span className="sg-nav-link-text">Results</span>
              </a>
              <a href="#pipeline" className="sg-nav-link">
                <span className="sg-nav-link-text">DP Pipeline</span>
              </a>
            </nav>

            <div className="flex items-stretch justify-self-end">
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme === "dark"}
                aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                className="flex items-center justify-center border-l border-[var(--border-grid)] px-3.5 transition-colors hover:bg-[var(--bg-elevated)]"
              >
                {theme === "light" ? (
                  <AnimatedMoon className="h-4 w-4 text-[#6366f1]" animateOnHover />
                ) : (
                  <AnimatedSun className="h-4 w-4 text-[#fbbf24]" animateOnHover />
                )}
              </button>

              <AnimateIcon animateOnHover className="flex items-stretch">
                <a
                  href="/Adaptive_Seam_Carving_Report.pdf"
                  download="Adaptive_Seam_Carving_Report.pdf"
                  className="sg-cta"
                >
                  <AnimatedDownload className="h-3.5 w-3.5" />
                  <span>Review Paper</span>
                </a>
              </AnimateIcon>

              <button
                type="button"
                onClick={handleCarve}
                disabled={!selectedFile || status === "processing"}
                className="sg-cta disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>{status === "processing" ? "Carving..." : "Run Carving"}</span>
                <AnimatedArrowUpRight className="sg-cta-icon h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 px-4 pb-16 pt-24 sm:px-8 lg:px-10">
        {/* Swiss-Grid Hero Section */}
        <section className="sg-tile mx-auto max-w-7xl">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="border-b border-[var(--border-grid)] p-7 lg:col-span-8 lg:border-b-0 lg:border-r lg:p-10">
              <span className="sg-label inline-block bg-[var(--text-primary)] px-2.5 py-1 !text-[var(--text-inverse)]">
                Content-Aware Retargeting
              </span>

              <h1 className="sg-display mt-5">
                Precision Adaptive{" "}
                <PointerHighlight
                  containerClassName="inline-block"
                  rectangleClassName="border-[var(--text-primary)] bg-[var(--accent-soft)] leading-loose"
                  pointerClassName="text-[var(--text-primary)] h-5 w-5"
                >
                  <span className="relative z-10">Seam Carving</span>
                </PointerHighlight>
              </h1>

              <div className="mt-5 flex flex-wrap items-center gap-3 text-sm font-medium text-[var(--text-primary)] sm:text-base">
                <LayoutTextFlip
                  text="ENGINE:"
                  words={[
                    "Dynamic Programming",
                    "Minimal Energy Seams",
                    "Zero Subject Distortion",
                  ]}
                />
              </div>
            </div>

            {/* Settled Telemetry Panel */}
            <div className="flex flex-col justify-between bg-[var(--bg-elevated)] p-7 lg:col-span-4 lg:p-8">
              <p className="sg-subtitle text-xs sm:text-sm">
                Evaluates vertical and horizontal energy paths at every step to
                resize images without distorting subjects.
              </p>

              <div className="mt-6 grid grid-cols-2 border-t border-l border-[var(--border-grid)]">
                <div className="col-span-2 border-r border-b border-[var(--border-grid)] bg-[var(--card-bg)] p-3.5">
                  <span className="sg-label">Complexity Reduction</span>
                  <p className="mt-1.5 font-mono text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
                    O(W·3<sup className="text-[11px]">H</sup>) → O(n·W·H)
                  </p>
                </div>
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--card-bg)] p-3.5">
                  <span className="sg-label">Per Seam</span>
                  <p className="mt-1 font-mono text-base font-semibold text-[var(--text-primary)]">
                    O(W·H)
                  </p>
                </div>
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--card-bg)] p-3.5">
                  <span className="sg-label">Seams Selected</span>
                  <p className="mt-1 font-mono text-base font-semibold text-[var(--text-primary)]">
                    {nSeams}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main Studio Workspace */}
        <section
          id="studio"
          className="mx-auto mt-6 grid max-w-7xl scroll-mt-24 grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Left Panel: Controls */}
          <div className="lg:col-span-4">
            <div className="sg-tile sg-corners flex h-full flex-col justify-between p-5 sm:p-6">
              <div>
                <div className="mb-4 flex items-center justify-between border-b border-[var(--border-grid)] pb-3">
                  <div className="flex items-center gap-2">
                    <AnimatedSlidersHorizontal
                      className="h-4 w-4 text-[var(--text-primary)]"
                      animateOnHover
                    />
                    <h2 className="sg-heading text-base sm:text-lg">Carving Controls</h2>
                  </div>
                  {imageDims && (
                    <span className="border border-[var(--border-grid)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                      {imageDims.width} × {imageDims.height}px
                    </span>
                  )}
                </div>

                {/* Upload Dropzone (Single or Multi-Image Batch) */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFilesSelected(e.dataTransfer.files);
                  }}
                  className="group cursor-pointer border border-dashed border-[var(--border-grid)] bg-[var(--bg-elevated)] p-4 text-center transition-colors hover:border-[var(--text-primary)]"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                  <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center border border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-primary)] transition-colors group-hover:bg-[var(--text-primary)] group-hover:text-[var(--text-inverse)]">
                    <AnimatedImagePlus className="h-5 w-5" animateOnHover />
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Upload Photo(s)
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Drop 1 image or multiple for batch carving (PNG, JPG)
                  </p>
                  <div className="mt-2 inline-flex items-center gap-2 border border-[var(--border-grid)] bg-[var(--bg-body)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-primary)]">
                    <span>
                      {batchItems.length > 1
                        ? `Batch: ${batchItems.length} images`
                        : `Active: ${selectedFile ? selectedFile.name : "None"}`}
                    </span>
                    <span className="text-[var(--text-muted)]">• Change</span>
                  </div>
                </div>

                {/* Batch Queue List (when 2+ files selected) */}
                {batchItems.length > 1 && (
                  <div className="mt-3 space-y-1.5 border border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="sg-label">Batch Queue ({batchCompletedCount}/{batchItems.length})</span>
                      {batchCompletedCount > 0 && (
                        <button
                          type="button"
                          onClick={handleDownloadBatchZip}
                          className="font-mono text-[10px] font-semibold uppercase underline text-[var(--text-primary)]"
                        >
                          Download Batch ZIP
                        </button>
                      )}
                    </div>
                    <div className="max-h-28 space-y-1 overflow-y-auto">
                      {batchItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveBatchId(item.id);
                            setSelectedFile(item.file);
                            setPreviewUrl(item.previewUrl);
                            if (item.result) {
                              setResult(item.result);
                            }
                          }}
                          className={cn(
                            "flex w-full items-center justify-between border px-2 py-1 text-left font-mono text-[10px]",
                            activeBatchId === item.id
                              ? "border-[var(--text-primary)] bg-[var(--bg-elevated)] font-semibold"
                              : "border-[var(--border-grid)] bg-[var(--bg-body)]"
                          )}
                        >
                          <span className="truncate pr-2 text-[var(--text-primary)]">{item.file.name}</span>
                          <span className="shrink-0 uppercase text-[var(--text-muted)]">
                            {item.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Sample Pills */}
                <div className="mt-4">
                  <p className="sg-label mb-1.5">Samples</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_IMAGES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => loadSampleFile(sample.src, sample.label)}
                        className={cn(
                          "border px-2.5 py-1 font-mono text-[11px] transition-colors",
                          selectedFile?.name === sample.label && batchItems.length === 0
                            ? "border-[var(--text-primary)] bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                            : "border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Energy Mode Toggle (Backward vs Forward Energy) with Professional Hover Notes */}
                <div className="mt-4">
                  <p className="sg-label mb-1.5">Energy Mode</p>
                  <div className="grid grid-cols-2 border border-[var(--border-grid)] bg-[var(--bg-body)] p-1">
                    <div className="group relative">
                      <button
                        type="button"
                        onClick={() => setEnergyMode("backward")}
                        className={cn(
                          "w-full py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors",
                          energyMode === "backward"
                            ? "bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        Backward (Sobel)
                      </button>
                      <div
                        role="tooltip"
                        className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 w-60 border border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5 text-left opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
                      >
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                          Backward Energy
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          Evaluates existing Sobel gradient energy being removed. Fast and ideal for smooth backgrounds.
                        </p>
                      </div>
                    </div>

                    <div className="group relative">
                      <button
                        type="button"
                        onClick={() => setEnergyMode("forward")}
                        className={cn(
                          "w-full py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors",
                          energyMode === "forward"
                            ? "bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        Forward Energy
                      </button>
                      <div
                        role="tooltip"
                        className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 w-60 border border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5 text-left opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
                      >
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                          Forward Energy
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          Anticipates new edge contrast created when seams close. Reduces artifacts in dense textures.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Seams Slider */}
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      Seams to Remove
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {nSeams}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={maxSeams}
                    value={nSeams}
                    onChange={(e) => setNSeams(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none bg-[var(--border-grid)] accent-[var(--text-primary)]"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                    <span>1</span>
                    <span>Max: {maxSeams}</span>
                  </div>
                </div>

                {/* Energy Map Toggle */}
                <label className="mt-4 flex cursor-pointer items-center justify-between border border-[var(--border-grid)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Generate Energy Map
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Include in viewport &amp; ZIP bundle
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeEnergyMap}
                    onChange={(e) => setIncludeEnergyMap(e.target.checked)}
                    className="h-4 w-4 accent-[var(--text-primary)]"
                  />
                </label>

                {errorMsg && (
                  <div className="mt-3 border border-[var(--text-primary)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="mt-5">
                <AnimateIcon animateOnHover className="w-full">
                  <PixelPromptButton
                    type="button"
                    onClick={handleCarve}
                    loading={status === "processing"}
                    disabled={!selectedFile}
                    className="w-full"
                  >
                    <AnimatedZap className="h-4 w-4" animate={status === "processing"} />
                    {status === "processing"
                      ? statusText
                      : batchItems.length > 1
                      ? `Run Batch (${batchItems.length} Images)`
                      : "Run Seam Carving (Enter)"}
                  </PixelPromptButton>
                </AnimateIcon>
              </div>
            </div>
          </div>

          {/* Right Panel: Interactive Mask Canvas + Enlarged Carousel Viewport */}
          <div id="viewport" className="sg-tile flex scroll-mt-24 flex-col p-5 sm:p-6 lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-grid)] pb-3">
              <div className="flex flex-wrap items-center gap-1 border border-[var(--border-grid)] bg-[var(--bg-elevated)] p-1">
                {CAROUSEL_MODES.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={
                      (tab.id !== "side-by-side" && !carvedSrc) ||
                      (tab.id === "seam-path" && !seamOverlaySrc) ||
                      (tab.id === "energy" && !energySrc) ||
                      (tab.id === "dp-table" && !dpTableSrc) ||
                      (tab.id === "dp-matrix" && !dpAnnotatedSrc)
                    }
                    onClick={() => setViewMode(tab.id)}
                    className={cn(
                      "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-35",
                      viewMode === tab.id
                        ? "bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {carvedSrc && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedResult(true)}
                    title="Zoom whole picture (+)"
                    aria-label="Zoom result full page"
                    className="inline-flex items-center gap-1 border border-[var(--border-grid)] bg-[var(--bg-body)] px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--text-inverse)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Zoom
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={loupeEnabled}
                    onClick={() => setLoupeEnabled((v) => !v)}
                    title="Toggle transparent optical magnifier lens (3×)"
                    className={cn(
                      "inline-flex items-center gap-2 border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors",
                      loupeEnabled
                        ? "border-[var(--text-primary)] bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                        : "border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                    )}
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Loupe</span>
                    <span
                      className={cn(
                        "inline-block h-1.5 w-1.5 rounded-full",
                        loupeEnabled ? "bg-[#22c55e]" : "bg-[var(--text-muted)]"
                      )}
                    />
                  </button>

                  {loupeEnabled && (
                    <div className="relative flex items-center gap-2 border border-[var(--border-grid)] bg-[var(--bg-body)] px-2.5 py-1">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        {loupeSize}px
                      </span>
                      <input
                        type="range"
                        min={30}
                        max={100}
                        step={2}
                        value={loupeSize}
                        aria-label="Adjust loupe circle size"
                        onMouseEnter={() => setShowLoupePreview(true)}
                        onMouseLeave={() => setShowLoupePreview(false)}
                        onPointerDown={() => setShowLoupePreview(true)}
                        onPointerUp={() => setShowLoupePreview(false)}
                        onBlur={() => setShowLoupePreview(false)}
                        onChange={(e) => {
                          setLoupeSize(Number(e.target.value));
                          triggerLoupePreview();
                        }}
                        className="h-1 w-20 cursor-pointer appearance-none bg-[var(--border-grid)] accent-[var(--text-primary)]"
                      />
                      {showLoupePreview && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-full left-1/2 z-50 mt-2 flex h-[116px] w-[116px] -translate-x-1/2 items-center justify-center border border-[var(--border-grid)] bg-[var(--bg-body)] shadow-xl"
                        >
                          <span
                            style={{
                              width: loupeSize,
                              height: loupeSize,
                              boxShadow:
                                "0 4px 14px rgba(0, 0, 0, 0.25), inset 0 0 0 1px rgba(255, 255, 255, 0.5)",
                            }}
                            className="rounded-full border border-[var(--text-primary)]/70 bg-transparent transition-all duration-75"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setStatus("idle");
                      setLiveProgress(null);
                      setLoupeEnabled(false);
                    }}
                    title="Return to Mask / Input Editor"
                    className="inline-flex items-center gap-1 border border-[var(--border-grid)] bg-[var(--bg-body)] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Edit
                  </button>

                  <ImagesBadge
                    images={zipBundleThumbnails}
                    text="Download ZIP Bundle"
                    folderSize={{ width: 42, height: 30 }}
                    teaserImageSize={{ width: 28, height: 20 }}
                    hoverImageSize={{ width: 64, height: 44 }}
                    hoverTranslateY={-42}
                    hoverSpread={26}
                    hoverRotation={15}
                    onDownloadZip={handleDownloadZip}
                  />

                  <AnimateIcon animateOnHover>
                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      className="inline-flex items-center gap-1.5 border border-[var(--border-grid)] bg-[var(--bg-body)] px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--text-inverse)]"
                    >
                      <AnimatedDownload className="h-3.5 w-3.5" />
                      PNG
                    </button>
                  </AnimateIcon>
                </div>
              )}
            </div>

            {/* Larger Picture Card Viewport */}
            <div className="relative flex min-h-[520px] flex-1 flex-col items-center justify-between overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-media)] p-3 sm:min-h-[580px] sm:p-4">
              {status === "processing" ? (
                <SeamCarvingMotionLoader imageSrc={previewUrl} statusText={statusText} />
              ) : !carvedSrc ? (
                <div className="flex w-full flex-1 flex-col items-center justify-between gap-2 text-center">
                  <MaskCanvas
                    imageSrc={previewUrl}
                    imageWidth={imageDims?.width ?? 400}
                    imageHeight={imageDims?.height ?? 300}
                    brushMode={brushMode}
                    brushSize={brushSize}
                    onBrushModeChange={setBrushMode}
                    onBrushSizeChange={setBrushSize}
                    onMaskChange={handleMaskChange}
                  />
                  <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <AnimatedSparkles className="h-3.5 w-3.5 text-[var(--text-primary)]" animateOnHover />
                    Paint <span className="font-semibold text-[#16a34a] dark:text-[#4ade80]">Protect</span> /{" "}
                    <span className="font-semibold text-[#dc2626] dark:text-[#f87171]">Remove</span> masks or press{" "}
                    <span className="font-semibold text-[var(--text-primary)]">Enter</span> to carve
                  </p>
                </div>
              ) : (
                <Carousel
                  count={availableModes.length}
                  activeIndex={activeSlideIndex}
                  onSlideChange={(idx) => {
                    const nextMode = availableModes[idx]?.id;
                    if (nextMode) setViewMode(nextMode);
                  }}
                  className="w-full"
                >
                  <CarouselContent>
                    {availableModes.map((mode, idx) => (
                      <CarouselItem
                        key={mode.id}
                        itemIndex={idx}
                        className="flex min-h-[430px] items-center justify-center px-2 sm:min-h-[470px]"
                      >
                        {mode.id === "slider" ? (
                          <div className="relative w-full max-w-3xl select-none">
                            <div className="relative overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-body)]">
                              <img
                                src={previewUrl}
                                alt="Original"
                                decoding="async"
                                className="block h-[390px] w-full object-contain sm:h-[440px]"
                              />
                              <div
                                className="absolute inset-0 overflow-hidden"
                                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                              >
                                <img
                                  src={carvedSrc}
                                  alt="Carved"
                                  decoding="async"
                                  className="block h-full w-full bg-[var(--bg-body)] object-contain"
                                />
                              </div>
                              <div
                                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--text-primary)]"
                                style={{ left: `${sliderPos}%` }}
                              />
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={sliderPos}
                              onChange={(e) => setSliderPos(Number(e.target.value))}
                              className="mt-3 w-full cursor-ew-resize accent-[var(--text-primary)]"
                            />
                            <div className="mt-1 flex justify-between font-mono text-[11px] text-[var(--text-secondary)]">
                              <span>
                                Original ({result?.original_dimensions.width}×{result?.original_dimensions.height})
                              </span>
                              <span>
                                Carved ({result?.carved_dimensions.width}×{result?.carved_dimensions.height})
                              </span>
                            </div>
                          </div>
                        ) : mode.id === "side-by-side" ? (
                          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5 text-center">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                Original ({result?.original_dimensions.width}×{result?.original_dimensions.height})
                              </span>
                              <img
                                src={previewUrl}
                                alt="Original"
                                decoding="async"
                                className="mx-auto h-80 w-full border border-[var(--border-grid)] bg-[var(--bg-body)] object-contain sm:h-96"
                              />
                            </div>
                            <div className="space-y-1.5 text-center">
                              <span className="font-mono text-[11px] text-[var(--text-primary)]">
                                Carved ({result?.carved_dimensions.width}×{result?.carved_dimensions.height})
                              </span>
                              <img
                                src={carvedSrc}
                                alt="Carved"
                                decoding="async"
                                className="mx-auto h-80 w-full border border-[var(--text-primary)] bg-[var(--bg-body)] object-contain sm:h-96"
                              />
                            </div>
                          </div>
                        ) : mode.id === "carved" ? (
                          <ImageLoupe
                            src={carvedSrc}
                            alt="Carved result"
                            enabled={loupeEnabled}
                            lensSize={loupeSize}
                            className="w-full border border-[var(--text-primary)] bg-[var(--bg-body)]"
                          />
                        ) : mode.id === "seam-path" ? (
                          seamOverlaySrc && (
                            <ImageLoupe
                              src={seamOverlaySrc}
                              alt="Minimum-energy seam path"
                              enabled={loupeEnabled}
                              lensSize={loupeSize}
                              className="w-full border border-[var(--text-primary)] bg-[var(--bg-body)]"
                            />
                          )
                        ) : mode.id === "energy" ? (
                          energySrc && (
                            <ImageLoupe
                              src={energySrc}
                              alt="Energy map"
                              enabled={loupeEnabled}
                              lensSize={loupeSize}
                              className="w-full border border-[var(--border-grid)] bg-[#0d0d1a]"
                            />
                          )
                        ) : mode.id === "dp-table" ? (
                          dpTableSrc && (
                            <ImageLoupe
                              src={dpTableSrc}
                              alt="DP cumulative cost table"
                              enabled={loupeEnabled}
                              lensSize={loupeSize}
                              className="w-full border border-[var(--border-grid)] bg-[#0d0d1a]"
                            />
                          )
                        ) : (
                          dpAnnotatedSrc && (
                            <ImageLoupe
                              src={dpAnnotatedSrc}
                              alt="DP Table cell values"
                              enabled={loupeEnabled}
                              lensSize={loupeSize}
                              className="w-full border border-[var(--border-grid)] bg-[#0d0d1a]"
                            />
                          )
                        )}
                      </CarouselItem>
                    ))}
                  </CarouselContent>

                  {/* Carousel Navigation + Keyboard Hint */}
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-grid)] pt-3">
                    <CarouselPrevious />
                    <div className="flex flex-col items-center gap-1">
                      <CarouselDots labels={availableModes.map((m) => m.label)} />
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                        Use ← / → keys to switch views
                      </span>
                    </div>
                    <CarouselNext />
                  </div>
                </Carousel>
              )}
            </div>

            {/* Result Metrics Strip */}
            {result && (
              <div className="mt-3 grid grid-cols-2 border-t border-l border-[var(--border-grid)] sm:grid-cols-4">
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5">
                  <p className="sg-label">Dimensions</p>
                  <p className="mt-1 flex items-center gap-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {result.original_dimensions.width}×{result.original_dimensions.height}
                    <ArrowRight className="h-3 w-3" />
                    {result.carved_dimensions.width}×{result.carved_dimensions.height}
                  </p>
                </div>
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5">
                  <p className="sg-label">Vertical</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {result.seams_removed.vertical}
                  </p>
                </div>
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5">
                  <p className="sg-label">Horizontal</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {result.seams_removed.horizontal}
                  </p>
                </div>
                <div className="border-r border-b border-[var(--border-grid)] bg-[var(--bg-body)] p-2.5">
                  <p className="sg-label">Time ({result.energy_mode || energyMode})</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {result.processing_time_ms} ms
                  </p>
                  {result.first_step_costs && (
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      V:{result.first_step_costs.vertical} / H:{result.first_step_costs.horizontal}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* DP Pipeline Section */}
        <section id="pipeline" className="mx-auto mt-6 max-w-7xl scroll-mt-24">
          <GoogleGeminiEffect
            active={status === "processing"}
            completed={status === "done"}
            liveProgress={liveProgress}
            liveStatusDetail={statusText}
            originalSrc={previewUrl}
            carvedSrc={carvedSrc}
            energySrc={energySrc}
            dpTableSrc={dpTableSrc}
            dpAnnotatedSrc={dpAnnotatedSrc}
            seamOverlaySrc={seamOverlaySrc}
          />
        </section>
      </main>

      {/* Full-Page Result Zoom Lightbox (+ / Esc) */}
      {expandedResult && carvedSrc && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpandedResult(false);
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 p-4 backdrop-blur-sm sm:p-8"
        >
          <div className="flex w-full max-w-6xl items-center justify-between border border-[var(--border-grid)] bg-[var(--bg-body)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              {CAROUSEL_MODES.map((tab) => {
                const disabled =
                  (tab.id !== "side-by-side" && !carvedSrc) ||
                  (tab.id === "seam-path" && !seamOverlaySrc) ||
                  (tab.id === "energy" && !energySrc) ||
                  (tab.id === "dp-table" && !dpTableSrc) ||
                  (tab.id === "dp-matrix" && !dpAnnotatedSrc);
                if (disabled) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    className={cn(
                      "px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors",
                      viewMode === tab.id
                        ? "bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setExpandedResult(false)}
              title="Close (Esc)"
              aria-label="Close full page view"
              className="inline-flex items-center gap-1 border border-[var(--text-primary)] bg-[var(--text-primary)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-inverse)]"
            >
              <X className="h-3.5 w-3.5" />
              Esc
            </button>
          </div>

          <div className="flex max-h-[82vh] w-full max-w-6xl items-center justify-center overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-body)] p-4">
            <img
              src={
                viewMode === "seam-path" && seamOverlaySrc
                  ? seamOverlaySrc
                  : viewMode === "energy" && energySrc
                  ? energySrc
                  : viewMode === "dp-table" && dpTableSrc
                  ? dpTableSrc
                  : viewMode === "dp-matrix" && dpAnnotatedSrc
                  ? dpAnnotatedSrc
                  : carvedSrc
              }
              alt="Expanded result"
              decoding="async"
              className="max-h-[76vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
