import React, { useEffect, useState } from 'react';
import { Ruler, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { GarmentFit } from '../../types';

interface SizeChartModalProps {
  open: boolean;
  onClose: () => void;
  initialFit?: GarmentFit;
  regularChartUrl?: string;
  oversizedChartUrl?: string;
}

export function SizeChartModal({
  open,
  onClose,
  initialFit = 'oversized',
  regularChartUrl = '/images/size-chart-duo.jpg',
  oversizedChartUrl = '/images/size-chart-duo.jpg',
}: SizeChartModalProps) {
  const [selectedFit, setSelectedFit] = useState<GarmentFit>(initialFit);
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    if (open) {
      setSelectedFit(initialFit);
      setZoom(1);
    }
  }, [open, initialFit]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeImageUrl =
    selectedFit === 'regular'
      ? regularChartUrl || oversizedChartUrl || '/images/size-chart-duo.jpg'
      : oversizedChartUrl || regularChartUrl || '/images/size-chart-duo.jpg';

  const hasBothCharts =
    Boolean(regularChartUrl?.trim()) &&
    Boolean(oversizedChartUrl?.trim()) &&
    regularChartUrl !== oversizedChartUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Garment Size Chart"
      data-testid="size-chart-modal"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-[24px] bg-[#FBF8F3] border border-[#E4D9C8] shadow-2xl overflow-hidden animate-in fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-[#141414] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#C8AE86]/20 text-[#DFC18D] flex items-center justify-center">
              <Ruler className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DFC18D]">
                DUO FASHIONS · Fit Guide
              </p>
              <h2 className="font-display text-sm sm:text-base font-bold uppercase tracking-tight">
                {hasBothCharts
                  ? `${selectedFit === 'regular' ? 'Regular Fit' : selectedFit === 'acid_wash' ? 'Acid Wash' : 'Oversized Fit'} Size Chart`
                  : 'Regular & Oversized Size Chart'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasBothCharts && (
              <div className="inline-flex rounded-full bg-white/10 p-1 text-[10px] font-bold uppercase tracking-[0.12em]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFit('oversized');
                    setZoom(1);
                  }}
                  className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                    selectedFit !== 'regular'
                      ? 'bg-[#C8AE86] text-[#141414]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Oversized
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFit('regular');
                    setZoom(1);
                  }}
                  className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                    selectedFit === 'regular'
                      ? 'bg-[#C8AE86] text-[#141414]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Regular
                </button>
              </div>
            )}

            {/* Zoom Controls */}
            <div className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1">
              <button
                type="button"
                aria-label="Zoom out size chart"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                disabled={zoom <= 1}
                className="p-1 rounded-full hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold px-1.5 min-w-[42px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in size chart"
                onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
                disabled={zoom >= 2.4}
                className="p-1 rounded-full hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  aria-label="Reset size chart zoom"
                  onClick={() => setZoom(1)}
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              aria-label="Close size chart"
              data-testid="size-chart-close-btn"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Zoomable Responsive Chart Area */}
        <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#FAF6EE]">
          <div className="min-h-full flex items-center justify-center">
            <img
              src={activeImageUrl}
              alt={`DUO FASHIONS ${selectedFit} fit size chart`}
              onClick={() => setZoom((z) => (z > 1 ? 1 : 1.75))}
              style={{
                width: `${zoom * 100}%`,
                maxWidth: zoom === 1 ? '100%' : 'none',
              }}
              className={`rounded-2xl border border-[#E4D9C8] bg-white shadow-sm object-contain transition-all duration-200 ${
                zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />
          </div>
        </div>

        {/* Mobile Bottom Zoom Hint */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 bg-white border-t border-[#E4D9C8] text-[11px] text-[#5C564E] shrink-0">
          <span>Tap image or use zoom controls to inspect measurements closely.</span>
          <div className="flex sm:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => (z > 1 ? 1 : 1.7))}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#141414] text-white font-bold uppercase tracking-[0.1em]"
            >
              {zoom > 1 ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
              {zoom > 1 ? 'Reset' : 'Zoom'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
