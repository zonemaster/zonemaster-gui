import { hasTestFailed, startDomainTest, testProgress } from '@/lib/client.js';
import StateMachine from '@/lib/StateMachine.ts';
import config from '@/config.ts';
import type { ValidationError } from '@/types.ts';
import { finishStoredTest, saveTest } from '@/lib/testStorage.ts';

const maxConsecutiveFailures = 10;

type DomainTestContext = {
    domain: string | null;
    testId: string | null;
    progress: number;
    error?:
        | {
              message: string;
              code: string;
              data?: ValidationError[];
          }
        | false;
};

export function createTestAgent() {
    const TestAgent = new StateMachine<DomainTestContext>({
        initial: 'idle',
        context: {
            domain: null,
            testId: null,
            progress: 0,
        },
        states: {
            idle: {
                on: { START: 'testing', ERROR: 'idle' },
                actions: {
                    START: (context, data) => {
                        context.domain = data.domain;
                        context.error = false;

                        startDomainTest(data)
                            .then(async (testId) => {
                                await saveTest({
                                    id: testId,
                                    type: 'single',
                                    domain: data.domain,
                                    createdAt: Date.now(),
                                    finished: false,
                                }).catch((error) => console.warn('Unable to save test history.', error));
                                context.testId = testId;
                                TestAgent.transition('PROGRESS', {
                                    progress: 0,
                                });
                            })
                            .catch((error) => {
                                context.error = error;

                                TestAgent.transition('ERROR', error);
                            });
                    },
                },
            },
            testing: {
                on: {
                    PROGRESS: 'testing',
                    COMPLETE: 'complete',
                    ERROR: 'idle',
                },
                actions: {
                    PROGRESS: async (context, payload) => {
                        context.progress = payload.progress;

                        document.title = config.setTitle(
                            `${payload.progress}% ${context.domain}`,
                        );

                        if (context.progress >= 100) {
                            if (context.testId) {
                                const failed = await hasTestFailed(context.testId).catch(() => false);
                                await finishStoredTest(context.testId, failed)
                                    .catch((error) => console.warn('Unable to update test history.', error));
                            }
                            TestAgent.transition('COMPLETE', { progress: 0 });
                            return;
                        }

                        let failures = 0;

                        const poll = () => {
                            if (!context.testId || TestAgent.getState() !== 'testing') return;

                            testProgress(context.testId).then(
                                (progress) => TestAgent.transition('PROGRESS', { progress }),
                                (error) => {
                                    if (++failures < maxConsecutiveFailures) {
                                        setTimeout(poll, config.pollingInterval);
                                        return;
                                    }

                                    context.error = error;
                                    TestAgent.transition('ERROR', error);
                                },
                            );
                        };

                        setTimeout(poll, config.pollingInterval);
                    },
                },
            },
            complete: {
                on: { RESET: 'idle' },
                actions: {
                    RESET: () => {
                        TestAgent.reset();
                    },
                },
            },
        },
    });

    return TestAgent;
}
