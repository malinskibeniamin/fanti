// Copyright 2026 Redpanda Data, Inc.

import { useState } from 'react';

import { Button } from '@/components/fanti/button';
import { Card } from '@/components/fanti/card';
import { type ZhuyinSymbol, ZY_MAP } from '@/content/discover';
import { useLocale } from '@/i18n/locale';
import { cn } from '@/lib/utils';

const OPTION_COUNT = 4;

interface ZhuyinQuestion {
  target: ZhuyinSymbol;
  options: readonly ZhuyinSymbol[];
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function createQuestions(): readonly ZhuyinQuestion[] {
  return shuffled(ZY_MAP).map((target) => {
    const decoys = shuffled(
      ZY_MAP.filter((symbol) => symbol.z !== target.z),
    ).slice(0, OPTION_COUNT - 1);

    return {
      target,
      options: shuffled([target, ...decoys]),
    };
  });
}

interface ZhuyinSymbolQuizProps {
  onExit: () => void;
}

function ZhuyinSymbolQuiz({ onExit }: ZhuyinSymbolQuizProps) {
  const { t } = useLocale();
  const [questions, setQuestions] = useState(createQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selectedSymbol, setSelectedSymbol] = useState<string>();

  function restart() {
    setQuestions(createQuestions());
    setCurrentIndex(0);
    setScore(0);
    setSelectedSymbol(undefined);
  }

  if (currentIndex >= questions.length) {
    return (
      <Card className="flex flex-col items-center gap-3.5 px-5 py-7 shadow-md">
        <div className="font-display text-xl">{t('quizDoneL')}</div>
        <div className="font-semibold text-[34px] tabular-nums">
          {score} / {questions.length}
        </div>
        <Button variant="secondary" size="lg" onClick={restart}>
          {t('retryQuizL')}
        </Button>
        <Button variant="ghost" onClick={onExit}>
          {t('backToQuizOptionsL')}
        </Button>
      </Card>
    );
  }

  const question = questions[currentIndex];
  const answered = selectedSymbol !== undefined;
  const correct = selectedSymbol === question.target.z;

  function selectAnswer(symbol: string) {
    if (answered) {
      return;
    }
    setSelectedSymbol(symbol);
    if (symbol === question.target.z) {
      setScore((currentScore) => currentScore + 1);
    }
  }

  function next() {
    if (!answered) {
      return;
    }
    setCurrentIndex((index) => index + 1);
    setSelectedSymbol(undefined);
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-muted-foreground text-sm tabular-nums">
        <span className="text-right">
          {currentIndex + 1} / {questions.length}
        </span>
        <Button variant="ghost" size="sm" onClick={onExit}>
          {t('exitQuizL')}
        </Button>
        <span>
          {t('scoreL')} {score}
        </span>
      </div>

      <Card className="flex flex-col items-center gap-5 px-5 py-6 shadow-md">
        <h2
          id="zhuyin-question-prompt"
          className="text-center text-muted-foreground text-sm"
        >
          {t('selectZhuyinFor')} {question.target.p}
        </h2>

        <fieldset
          aria-labelledby="zhuyin-question-prompt"
          className="grid w-full max-w-[440px] grid-cols-2 gap-2.5"
        >
          {question.options.map((option) => {
            const isCorrect = option.z === question.target.z;
            const isSelected = option.z === selectedSymbol;

            return (
              <Button
                variant="outline"
                size="lg"
                key={option.z}
                type="button"
                disabled={answered}
                onClick={() => selectAnswer(option.z)}
                className={cn(
                  'min-h-24 cursor-pointer rounded-xl px-3 py-3 font-display text-4xl text-foreground transition-colors hover:bg-gold-300/30 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                  answered &&
                    isCorrect &&
                    'bg-accent/16 text-status-exact opacity-100',
                  answered &&
                    isSelected &&
                    !isCorrect &&
                    'bg-destructive/10 text-status-manual opacity-100',
                )}
              >
                {option.z}
              </Button>
            );
          })}
        </fieldset>

        <div aria-live="polite" className="flex flex-col items-center gap-3">
          {answered ? (
            <>
              <div
                className={cn(
                  'text-center text-sm',
                  correct ? 'text-status-exact' : 'text-status-manual',
                )}
              >
                {correct ? t('rightFb') : `${t('wrongFb')}${question.target.z}`}
              </div>
              <Button variant="secondary" onClick={next}>
                {t('nextQ')}
              </Button>
            </>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

export { ZhuyinSymbolQuiz };
