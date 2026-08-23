import { create } from '@bufbuild/protobuf';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';

import { QuizTab } from '@/components/study/quiz-tab';
import { ZY_MAP } from '@/content/discover';
import {
  type Character,
  CharacterSchema,
  DictionaryService,
} from '@/gen/fanti/v1/dictionary_pb';
import {
  QuestionType,
  QuizQuestionSchema,
  QuizSchema,
  type SubmitQuizAnswerResponse,
  SubmitQuizAnswerResponseSchema,
} from '@/gen/fanti/v1/study_pb';
import { useLocaleStore } from '@/i18n/locale';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  queryData: {
    dueCards: [] as unknown[],
    characters: [] as Character[],
  },
  queryError: undefined as { rawMessage: string } | undefined,
  queryHasData: true,
  refetch: vi.fn(),
  submit: vi.fn(),
  submitSuccess: undefined as
    | ((response: SubmitQuizAnswerResponse) => Promise<void>)
    | undefined,
}));

vi.mock('@connectrpc/connect-query', () => ({
  createConnectQueryKey: vi.fn(),
  useMutation: (
    _method: unknown,
    options?: {
      onSuccess?: (response: SubmitQuizAnswerResponse) => Promise<void>;
    },
  ) => {
    mocks.submitSuccess = options?.onSuccess;
    return { isPending: false, mutate: mocks.submit };
  },
  useQuery: (method: unknown, input: unknown) => {
    mocks.query(method, input);
    return {
      data: mocks.queryHasData ? mocks.queryData : undefined,
      error: mocks.queryError,
      isError: mocks.queryError !== undefined,
      refetch: mocks.refetch,
    };
  },
  useTransport: vi.fn(),
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/components/study/stroke-practice-quiz', () => ({
  StrokePracticeQuiz: ({
    glyph,
    onResult,
  }: {
    glyph: string;
    onResult: (correct: boolean) => void;
  }) => (
    <button type="button" onClick={() => onResult(true)}>
      Grade {glyph} correct
    </button>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queryData.dueCards = [];
  mocks.queryData.characters = [];
  mocks.queryError = undefined;
  mocks.queryHasData = true;
  useLocaleStore.setState({ locale: 'en' });
});

test('records the handwriting grade as the write-question result', async () => {
  const user = userEvent.setup();
  const quiz = create(QuizSchema, {
    name: 'quizzes/quiz-1',
    currentIndex: 0,
    questions: [
      create(QuizQuestionSchema, {
        type: QuestionType.WRITE,
        character: '馬',
      }),
    ],
  });
  render(
    <QuizTab
      quiz={quiz}
      onQuizChange={vi.fn()}
      onStart={vi.fn()}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Grade 馬 correct' }));

  expect(mocks.submit).toHaveBeenCalledWith({
    name: 'quizzes/quiz-1',
    questionIndex: 0,
    answer: { case: 'selfCorrect', value: true },
  });

  await act(async () => {
    await mocks.submitSuccess?.(
      create(SubmitQuizAnswerResponseSchema, { correct: true, quiz }),
    );
  });

  expect(
    screen.queryByRole('button', { name: 'Grade 馬 correct' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next' })).toBeVisible();
});

test('starts a dedicated Zhuyin symbol quiz from the reading selector', async () => {
  const user = userEvent.setup();
  const onStart = vi.fn();
  render(
    <QuizTab
      quiz={undefined}
      onQuizChange={vi.fn()}
      onStart={onStart}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: '注音' }));
  await user.click(screen.getByRole('button', { name: 'Start quiz' }));

  expect(onStart).not.toHaveBeenCalled();
  const prompt = screen.getByRole('heading', {
    name: /Select the Zhuyin for/,
  });
  const romanization = prompt.textContent?.replace(
    'Select the Zhuyin for ',
    '',
  );
  const correctSymbol = ZY_MAP.find((symbol) => symbol.p === romanization)?.z;
  expect(correctSymbol).toBeDefined();

  const optionButtons = screen.getAllByRole('button', {
    name: /^[ㄅ-ㄩ]$/u,
  });
  expect(optionButtons).toHaveLength(4);
  const wrongOption = optionButtons.find(
    (option) => option.textContent !== correctSymbol,
  );
  expect(wrongOption).toBeDefined();
  if (!wrongOption) {
    throw new Error('Expected a wrong Zhuyin option');
  }

  await user.click(wrongOption);

  expect(screen.getByText(`Correct answer: ${correctSymbol}`)).toBeVisible();
  expect(optionButtons.every((option) => option.hasAttribute('disabled'))).toBe(
    true,
  );

  await user.click(screen.getByRole('button', { name: 'Next' }));

  expect(screen.getByText('2 / 37')).toBeVisible();
});

test('starts a separate quiz for full Zhuyin readings of common characters', async () => {
  const user = userEvent.setup();
  const onStart = vi.fn();
  mocks.queryData.characters = [
    create(CharacterSchema, {
      traditional: '馬',
      zhuyin: 'ㄇㄚˇ',
      frequencyRank: 1,
    }),
    create(CharacterSchema, {
      traditional: '愛',
      zhuyin: 'ㄞˋ',
      frequencyRank: 2,
    }),
    create(CharacterSchema, {
      traditional: '書',
      zhuyin: 'ㄕㄨ',
      frequencyRank: 3,
    }),
    create(CharacterSchema, {
      traditional: '龍',
      zhuyin: 'ㄌㄨㄥˊ',
      frequencyRank: 4,
    }),
    create(CharacterSchema, {
      traditional: '火',
      zhuyin: 'ㄏㄨㄛˇ',
      frequencyRank: 5,
    }),
  ];
  render(
    <QuizTab
      quiz={undefined}
      onQuizChange={vi.fn()}
      onStart={onStart}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: '注音' }));
  await user.click(screen.getByRole('button', { name: 'Daily characters' }));
  await user.click(screen.getByRole('button', { name: 'Start quiz' }));

  expect(onStart).not.toHaveBeenCalled();
  expect(mocks.query).toHaveBeenCalledWith(
    DictionaryService.method.listCharacters,
    {
      filter: 'catalog_kind = "curriculum"',
      orderBy: 'frequency_rank',
      pageSize: 200,
    },
  );
  const prompt = screen.getByRole('heading', {
    name: /Select the Zhuyin for/,
  });
  const character = prompt.textContent?.replace('Select the Zhuyin for ', '');
  const correctZhuyin = mocks.queryData.characters.find(
    (entry) => entry.traditional === character,
  )?.zhuyin;
  expect(correctZhuyin).toBeDefined();

  const optionButtons = screen.getAllByRole('button', {
    name: /^[ㄅ-ㄩ˙ˊˇˋ]+$/u,
  });
  expect(optionButtons).toHaveLength(4);
  const wrongOption = optionButtons.find(
    (option) => option.textContent !== correctZhuyin,
  );
  expect(wrongOption).toBeDefined();
  if (!wrongOption) {
    throw new Error('Expected a wrong character-reading option');
  }

  await user.click(wrongOption);

  expect(screen.getByText(`Correct answer: ${correctZhuyin}`)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('2 / 5')).toBeVisible();
});

test('shows a retryable error when daily characters cannot load', async () => {
  const user = userEvent.setup();
  mocks.queryError = { rawMessage: 'Connection unavailable' };
  render(
    <QuizTab
      quiz={undefined}
      onQuizChange={vi.fn()}
      onStart={vi.fn()}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: '注音' }));
  await user.click(screen.getByRole('button', { name: 'Daily characters' }));
  await user.click(screen.getByRole('button', { name: 'Start quiz' }));

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not load daily charactersConnection unavailable',
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(mocks.refetch).toHaveBeenCalledOnce();
});

test('shows a cancellable loading state for daily characters', async () => {
  const user = userEvent.setup();
  mocks.queryHasData = false;
  render(
    <QuizTab
      quiz={undefined}
      onQuizChange={vi.fn()}
      onStart={vi.fn()}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: '注音' }));
  await user.click(screen.getByRole('button', { name: 'Daily characters' }));
  await user.click(screen.getByRole('button', { name: 'Start quiz' }));

  expect(
    screen.getByRole('status', { name: 'Loading daily characters' }),
  ).toBeVisible();
  await user.click(
    screen.getByRole('button', { name: 'Back to quiz options' }),
  );
  expect(
    screen.getByRole('button', { name: 'Daily characters' }),
  ).toBeVisible();
});

test('explains when there are not enough distinct daily readings', async () => {
  const user = userEvent.setup();
  render(
    <QuizTab
      quiz={undefined}
      onQuizChange={vi.fn()}
      onStart={vi.fn()}
      onRetry={vi.fn()}
      startPending={false}
    />,
  );

  await user.click(screen.getByRole('button', { name: '注音' }));
  await user.click(screen.getByRole('button', { name: 'Daily characters' }));
  await user.click(screen.getByRole('button', { name: 'Start quiz' }));

  expect(
    screen.getByRole('status', { name: 'Not enough characters yet' }),
  ).toHaveTextContent('at least 4 common characters');
});
