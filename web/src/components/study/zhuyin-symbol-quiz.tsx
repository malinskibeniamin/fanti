import { useQuery } from '@connectrpc/connect-query';
import { useState } from 'react';

import { Button } from '@/components/fanti/button';
import { Card } from '@/components/fanti/card';
import { EmptyState } from '@/components/fanti/empty-state';
import { ErrorState } from '@/components/fanti/error-state';
import { Skeleton } from '@/components/fanti/skeleton';
import { ZY_MAP } from '@/content/discover';
import {
  type Character,
  DictionaryService,
} from '@/gen/fanti/v1/dictionary_pb';
import { useLocale } from '@/i18n/locale';
import type { StringKey } from '@/i18n/strings';
import { cn } from '@/lib/utils';

const OPTION_COUNT = 4;
const CHARACTER_PAGE_SIZE = 200;
const COMMON_CHARACTER_POOL_SIZE = 50;
const CHARACTER_QUESTION_COUNT = 10;

interface ZhuyinChoiceQuestion {
  prompt: string;
  answer: string;
  options: readonly string[];
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function createSymbolQuestions(): readonly ZhuyinChoiceQuestion[] {
  return shuffled(ZY_MAP).map((target) => {
    const decoys = shuffled(
      ZY_MAP.filter((symbol) => symbol.z !== target.z),
    ).slice(0, OPTION_COUNT - 1);

    return {
      prompt: target.p,
      answer: target.z,
      options: shuffled([target, ...decoys]).map((symbol) => symbol.z),
    };
  });
}

function usableCharacters(characters: readonly Character[]): Character[] {
  return characters
    .filter(
      (character) =>
        character.frequencyRank > 0 &&
        character.traditional.trim() !== '' &&
        character.zhuyin.trim() !== '',
    )
    .slice(0, COMMON_CHARACTER_POOL_SIZE);
}

function createCharacterQuestions(
  characters: readonly Character[],
): readonly ZhuyinChoiceQuestion[] {
  const readings = [
    ...new Set(characters.map((character) => character.zhuyin)),
  ];

  return shuffled(characters)
    .slice(0, CHARACTER_QUESTION_COUNT)
    .map((target) => ({
      prompt: target.traditional,
      answer: target.zhuyin,
      options: shuffled([
        target.zhuyin,
        ...shuffled(
          readings.filter((reading) => reading !== target.zhuyin),
        ).slice(0, OPTION_COUNT - 1),
      ]),
    }));
}

interface ZhuyinChoiceQuizProps {
  createQuestions: () => readonly ZhuyinChoiceQuestion[];
  onExit: () => void;
  promptKey: StringKey;
  promptVariant: 'character' | 'sound';
}

function ZhuyinChoiceQuiz({
  createQuestions,
  onExit,
  promptKey,
  promptVariant,
}: ZhuyinChoiceQuizProps) {
  const { t } = useLocale();
  const [questions, setQuestions] = useState(createQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string>();

  function restart() {
    setQuestions(createQuestions());
    setCurrentIndex(0);
    setScore(0);
    setSelectedAnswer(undefined);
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
  const answered = selectedAnswer !== undefined;
  const correct = selectedAnswer === question.answer;

  function selectAnswer(answer: string) {
    if (answered) {
      return;
    }
    setSelectedAnswer(answer);
    if (answer === question.answer) {
      setScore((currentScore) => currentScore + 1);
    }
  }

  function next() {
    if (!answered) {
      return;
    }
    setCurrentIndex((index) => index + 1);
    setSelectedAnswer(undefined);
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
          {t(promptKey)}{' '}
          <span
            className={cn(
              promptVariant === 'character' &&
                'mt-2 block font-display text-[72px] leading-none text-foreground',
            )}
          >
            {question.prompt}
          </span>
        </h2>

        <fieldset
          aria-labelledby="zhuyin-question-prompt"
          className="grid w-full max-w-[440px] grid-cols-2 gap-2.5"
        >
          {question.options.map((option) => {
            const isCorrect = option === question.answer;
            const isSelected = option === selectedAnswer;

            return (
              <Button
                variant="outline"
                size="lg"
                key={option}
                type="button"
                disabled={answered}
                onClick={() => selectAnswer(option)}
                className={cn(
                  'min-h-24 cursor-pointer rounded-xl px-3 py-3 text-foreground transition-colors hover:bg-gold-300/30 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                  promptVariant === 'sound'
                    ? 'font-ui font-semibold text-4xl'
                    : 'font-ui font-semibold text-2xl',
                  answered &&
                    isCorrect &&
                    'bg-accent/16 text-status-exact opacity-100',
                  answered &&
                    isSelected &&
                    !isCorrect &&
                    'bg-destructive/10 text-status-manual opacity-100',
                )}
              >
                {option}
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
                {correct ? t('rightFb') : `${t('wrongFb')}${question.answer}`}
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

interface ZhuyinQuizProps {
  onExit: () => void;
}

function ZhuyinSymbolQuiz({ onExit }: ZhuyinQuizProps) {
  return (
    <ZhuyinChoiceQuiz
      createQuestions={createSymbolQuestions}
      onExit={onExit}
      promptKey="selectZhuyinFor"
      promptVariant="sound"
    />
  );
}

function ZhuyinCharacterQuiz({ onExit }: ZhuyinQuizProps) {
  const { t } = useLocale();
  const charactersQuery = useQuery(DictionaryService.method.listCharacters, {
    filter: 'catalog_kind = "curriculum"',
    orderBy: 'frequency_rank',
    pageSize: CHARACTER_PAGE_SIZE,
  });

  if (charactersQuery.isError) {
    return (
      <div className="flex flex-col gap-3">
        <ErrorState
          title={t('zhuyinCharactersErrorT')}
          description={charactersQuery.error.rawMessage}
          onRetry={() => charactersQuery.refetch()}
        />
        <Button variant="ghost" onClick={onExit}>
          {t('backToQuizOptionsL')}
        </Button>
      </div>
    );
  }

  if (!charactersQuery.data) {
    return (
      <div className="flex flex-col gap-3">
        <Card
          role="status"
          aria-label={t('loadingZhuyinCharactersL')}
          className="flex flex-col gap-4 px-5 py-7"
        >
          <Skeleton className="mx-auto h-5 w-40" />
          <Skeleton className="mx-auto h-20 w-20" />
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </Card>
        <Button variant="ghost" onClick={onExit}>
          {t('backToQuizOptionsL')}
        </Button>
      </div>
    );
  }

  const characters = usableCharacters(charactersQuery.data.characters);
  if (new Set(characters.map((character) => character.zhuyin)).size < 4) {
    return (
      <div role="status" aria-label={t('zhuyinCharactersUnavailableT')}>
        <EmptyState
          glyph="注"
          title={t('zhuyinCharactersUnavailableT')}
          description={t('zhuyinCharactersUnavailableTxt')}
          action={
            <Button variant="outline" onClick={onExit}>
              {t('backToQuizOptionsL')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <ZhuyinChoiceQuiz
      createQuestions={() => createCharacterQuestions(characters)}
      onExit={onExit}
      promptKey="selectZhuyinForCharacter"
      promptVariant="character"
    />
  );
}

export { ZhuyinCharacterQuiz, ZhuyinSymbolQuiz };
