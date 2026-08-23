import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Images, LoaderCircle, Search } from 'lucide-react';
import type { ViewName } from '../types/drawing';
import type { UploadedQuestionImage } from '../services/imageUploadApi';
import { validateQuestionImagePair } from '../services/questionImagePair';
import { matchQuestionImages, type MatchCandidateOption } from '../services/questionMatchApi';
import { PhotoUploadSlot } from './PhotoUploadSlot';

const VIEW_OPTIONS: Array<{ value: ViewName; label: string }> = [
  { value: 'front', label: '主视图' },
  { value: 'top', label: '俯视图' },
  { value: 'left', label: '左视图' },
];

interface ImageSlot {
  viewType: ViewName;
  uploaded: UploadedQuestionImage | null;
}

type MatchState =
  | { stage: 'idle' }
  | { stage: 'matching' }
  | { stage: 'matched'; questionId: string; reason: string }
  | { stage: 'candidates'; options: MatchCandidateOption[]; recommendedId: string | null; reason: string }
  | { stage: 'unmatched'; message: string }
  | { stage: 'error'; message: string };

export function PhotoUploadPanel({ onQuestionMatched }: { onQuestionMatched: (questionId: string, givenViews: ViewName[]) => void }) {
  const [slots, setSlots] = useState<[ImageSlot, ImageSlot]>([
    { viewType: 'front', uploaded: null },
    { viewType: 'top', uploaded: null },
  ]);
  const [matchState, setMatchState] = useState<MatchState>({ stage: 'idle' });
  const [retryNumber, setRetryNumber] = useState(0);

  const updateSlot = (index: 0 | 1, patch: Partial<ImageSlot>) => {
    setSlots((current) => {
      const next: [ImageSlot, ImageSlot] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const pairError = validateQuestionImagePair(slots);
  const matchKey = useMemo(() => {
    if (pairError || !slots[0].uploaded || !slots[1].uploaded) return null;
    return slots.map((slot) => `${slot.uploaded!.uploadId}:${slot.viewType}`).join('|');
  }, [pairError, slots]);

  useEffect(() => {
    if (!matchKey || !slots[0].uploaded || !slots[1].uploaded) {
      setMatchState({ stage: 'idle' });
      return;
    }
    const controller = new AbortController();
    setMatchState({ stage: 'matching' });
    void matchQuestionImages(
      slots.map((slot) => ({ uploadId: slot.uploaded!.uploadId, viewType: slot.viewType })),
      controller.signal,
    ).then((result) => {
      if (result.status === 'matched' && result.questionId && result.confidence === 'high' && !result.candidateOptions?.length) {
        onQuestionMatched(result.questionId, slots.map((slot) => slot.viewType));
        return;
      }
      if (result.candidateOptions?.length) {
        setMatchState({
          stage: 'candidates',
          options: result.candidateOptions,
          recommendedId: result.questionId,
          reason: result.reason,
        });
        return;
      }
      setMatchState({
        stage: 'unmatched',
        message: result.status === 'matched'
          ? '当前匹配置信度不足，请重新识图'
          : result.reason || (result.status === 'no_match' ? '题库中暂未找到对应题目' : '当前图片不足以可靠匹配题目'),
      });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setMatchState({
        stage: 'error',
        message: error instanceof Error ? error.message : '题库识图匹配失败，请重试',
      });
    });
    return () => controller.abort();
  }, [matchKey, onQuestionMatched, retryNumber]);

  return (
    <section className="panel photo-upload">
      <div className="panel-title"><Images size={16} />上传两张投影图</div>
      <p className="panel-text">支持拍照、选择文件、拖入或粘贴图片。每张图片只包含一个视图，并选择正确的视图名称。</p>

      <div className="photo-upload__slots">
        {slots.map((slot, index) => (
          <PhotoUploadSlot
            key={index}
            slotNumber={index + 1}
            viewType={slot.viewType}
            viewOptions={VIEW_OPTIONS}
            onViewTypeChange={(viewType) => updateSlot(index as 0 | 1, { viewType })}
            onUploadChange={(uploaded) => updateSlot(index as 0 | 1, { uploaded })}
          />
        ))}
      </div>

      <PairStatus
        error={pairError}
        matchState={matchState}
        onRetry={() => setRetryNumber((value) => value + 1)}
        onSelectCandidate={(questionId) => onQuestionMatched(questionId, slots.map((slot) => slot.viewType))}
      />
    </section>
  );
}

function PairStatus({
  error,
  matchState,
  onRetry,
  onSelectCandidate,
}: {
  error: string | null;
  matchState: MatchState;
  onRetry: () => void;
  onSelectCandidate: (questionId: string) => void;
}) {
  if (error) return <div className="photo-upload__pair-status">{error}</div>;
  if (matchState.stage === 'matching') {
    return (
      <div className="photo-upload__pair-status photo-upload__pair-status--matching">
        <LoaderCircle className="spin" size={14} />正在解析图片结构并复核题库（最长等待约 100 秒）…
      </div>
    );
  }
  if (matchState.stage === 'matched') {
    return (
      <div className="photo-upload__pair-status photo-upload__pair-status--ready">
        <CheckCircle2 size={14} />已匹配 {matchState.questionId}，正在打开题目
      </div>
    );
  }
  if (matchState.stage === 'candidates') {
    return (
      <div className="photo-upload__pair-status photo-upload__pair-status--candidates">
        <div className="photo-upload__candidate-copy">
          <strong>识图结果需要确认</strong>
          <span>{matchState.reason || '当前图片存在相似题目，先选择正确题号。'}</span>
        </div>
        <div className="photo-upload__candidate-list">
          {matchState.options.map((candidate) => (
            <button
              key={candidate.id}
              className={`tool-btn${candidate.id === matchState.recommendedId ? ' tool-btn--primary' : ''}`}
              type="button"
              onClick={() => onSelectCandidate(candidate.id)}
            >
              {candidate.id === matchState.recommendedId ? '模型建议：' : ''}{candidate.id} · {candidate.title}
            </button>
          ))}
        </div>
        <button className="tool-btn" type="button" onClick={onRetry}>重新识图</button>
      </div>
    );
  }
  if (matchState.stage === 'unmatched' || matchState.stage === 'error') {
    return (
      <div className="photo-upload__pair-status photo-upload__pair-status--error">
        <span><AlertCircle size={14} />{matchState.message}</span>
        <button className="tool-btn" type="button" onClick={onRetry}><Search size={13} />重新识图</button>
      </div>
    );
  }
  return (
    <div className="photo-upload__pair-status photo-upload__pair-status--matching">
      <Search size={14} />两张图片已准备好，即将开始识图匹配
    </div>
  );
}
