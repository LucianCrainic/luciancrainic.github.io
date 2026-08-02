export const ROBOT_TEST_ID = 'T01-TC01';
export const ROBOT_TEST_TITLE = 'T01-TC01 Verify SUT Responds Before Coffee Timeout';
export const ROBOT_TEST_COMMAND = '$ robot -t "T01-TC01" test.robot';

export type SourceLanguage = 'robot' | 'python';

export type TestExecutionState =
  | 'idle'
  | 'starting'
  | 'connecting'
  | 'session-start'
  | 'requesting'
  | 'firmware-read'
  | 'fault-warning'
  | 'retrying'
  | 'receiving'
  | 'asserting'
  | 'logging'
  | 'closing'
  | 'passed'
  | 'resetting';

export type TestExecutionMode = 'standard' | 'fault-recovery';

export type TerminalLineTone =
  'command' | 'structure' | 'info' | 'transport' | 'assertion' | 'warning' | 'success' | 'path';

export interface TerminalLine {
  id: string;
  text: string;
  tone: TerminalLineTone;
}

export interface ActiveSourceLines {
  robot?: string;
  python?: string;
}

export type SourceLineTone = 'section' | 'setting' | 'keyword' | 'comment' | 'decorator' | 'code';

export type SourceTokenTone =
  | 'plain'
  | 'section'
  | 'setting'
  | 'gherkin'
  | 'keyword'
  | 'variable'
  | 'argument'
  | 'comment'
  | 'python-keyword'
  | 'type'
  | 'function'
  | 'string'
  | 'property'
  | 'operator';

export interface SourceCodeToken {
  text: string;
  tone: SourceTokenTone;
}

export interface SourceCodeLine {
  id: string;
  text: string;
  tone: SourceLineTone;
  tokens: readonly SourceCodeToken[];
}

export interface TestExecutionStep {
  state: TestExecutionState;
  delayMs: number;
  terminalLines: readonly TerminalLine[];
  activeFile: SourceLanguage;
  activeSourceLines?: ActiveSourceLines;
  status: string;
  communicationStage: string;
}

export interface TestExecutionSnapshot {
  state: TestExecutionState;
  mode: TestExecutionMode;
  terminalLines: readonly TerminalLine[];
  activeFile: SourceLanguage;
  activeSourceLines: ActiveSourceLines;
  status: string;
  communicationStage: string;
  running: boolean;
  complete: boolean;
}

export interface ExecutionPlanOptions {
  reducedMotion?: boolean;
  mode?: TestExecutionMode;
}

export type StartExecutionOptions = ExecutionPlanOptions;

export interface RobotTestExecutionControllerOptions {
  onSnapshot: (snapshot: TestExecutionSnapshot) => void;
  onComplete?: (snapshot: TestExecutionSnapshot) => void;
  delayScale?: number;
}

export interface RobotTestExecutionController {
  start: (options?: StartExecutionOptions) => boolean;
  completeNow: () => boolean;
  reset: () => void;
  dispose: () => void;
  getSnapshot: () => TestExecutionSnapshot;
}

const line = (id: string, text: string, tone: TerminalLineTone): TerminalLine => ({
  id,
  text,
  tone
});

const sourceToken = (text: string, tone: SourceTokenTone = 'plain'): SourceCodeToken => ({
  text,
  tone
});

const sourceLine = (
  id: string,
  tone: SourceLineTone,
  ...tokens: readonly SourceCodeToken[]
): SourceCodeLine => ({ id, text: tokens.map((token) => token.text).join(''), tone, tokens });

const plainLine = (id: string): SourceCodeLine => sourceLine(id, 'code', sourceToken(' '));

export const ROBOT_TEST_SOURCE: readonly SourceCodeLine[] = [
  sourceLine('settings-heading', 'section', sourceToken('*** Settings ***', 'section')),
  sourceLine(
    'suite-documentation',
    'comment',
    sourceToken('Documentation', 'setting'),
    sourceToken('     '),
    sourceToken('Public Robot Framework BDD demonstration.', 'comment')
  ),
  sourceLine(
    'library',
    'setting',
    sourceToken('Library', 'setting'),
    sourceToken('           '),
    sourceToken('keywords.EmbeddedSystemKeywords', 'argument')
  ),
  sourceLine(
    'teardown',
    'setting',
    sourceToken('Test Teardown', 'setting'),
    sourceToken('     '),
    sourceToken('Close Test Session', 'keyword')
  ),
  plainLine('robot-empty-1'),
  sourceLine('variables-heading', 'section', sourceToken('*** Variables ***', 'section')),
  sourceLine(
    'test-id-variable',
    'setting',
    sourceToken('${TEST_ID}', 'variable'),
    sourceToken('               '),
    sourceToken('T01-TC01', 'string')
  ),
  sourceLine(
    'status-variable',
    'setting',
    sourceToken('${EXPECTED_STATUS}', 'variable'),
    sourceToken('       '),
    sourceToken('READY', 'string')
  ),
  plainLine('robot-empty-2'),
  sourceLine('tests-heading', 'section', sourceToken('*** Test Cases ***', 'section')),
  sourceLine('test-case', 'keyword', sourceToken(ROBOT_TEST_TITLE, 'keyword')),
  sourceLine(
    'test-documentation',
    'comment',
    sourceToken('    '),
    sourceToken('[Documentation]', 'setting'),
    sourceToken('    '),
    sourceToken('Public demo using fictional values only.', 'comment')
  ),
  sourceLine(
    'test-tags',
    'setting',
    sourceToken('    '),
    sourceToken('[Tags]', 'setting'),
    sourceToken('             '),
    sourceToken('bdd    embedded    portfolio', 'argument')
  ),
  sourceLine(
    'connect',
    'keyword',
    sourceToken('    '),
    sourceToken('Given', 'gherkin'),
    sourceToken(' Simulator Connection Is Open', 'keyword')
  ),
  sourceLine(
    'start-session',
    'keyword',
    sourceToken('    '),
    sourceToken('And', 'gherkin'),
    sourceToken(' Test Session Is Started', 'keyword'),
    sourceToken('    '),
    sourceToken('${TEST_ID}', 'variable')
  ),
  sourceLine(
    'send-health',
    'keyword',
    sourceToken('    '),
    sourceToken('When', 'gherkin'),
    sourceToken(' System Health Is Requested', 'keyword')
  ),
  sourceLine(
    'assert-ready',
    'keyword',
    sourceToken('    '),
    sourceToken('Then', 'gherkin'),
    sourceToken(' SUT Response Status Should Be', 'keyword'),
    sourceToken('    '),
    sourceToken('${EXPECTED_STATUS}', 'variable')
  ),
  sourceLine(
    'coffee-log',
    'comment',
    sourceToken('    '),
    sourceToken('And', 'gherkin'),
    sourceToken(' Test Note Is Logged', 'keyword'),
    sourceToken('    '),
    sourceToken('The SUT is awake. Engineering may proceed.', 'string')
  )
];

export const PYTHON_KEYWORD_SOURCE: readonly SourceCodeLine[] = [
  sourceLine(
    'python-import',
    'decorator',
    sourceToken('from', 'python-keyword'),
    sourceToken(' client '),
    sourceToken('import', 'python-keyword'),
    sourceToken(' SimulatorClient', 'type')
  ),
  plainLine('python-empty-1'),
  sourceLine(
    'python-disclaimer',
    'comment',
    sourceToken('# Display code only; no module is imported or executed.', 'comment')
  ),
  plainLine('python-empty-2'),
  sourceLine(
    'library-class',
    'keyword',
    sourceToken('class', 'python-keyword'),
    sourceToken(' EmbeddedSystemKeywords', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'library-scope',
    'setting',
    sourceToken('    ROBOT_LIBRARY_SCOPE', 'property'),
    sourceToken(' = ', 'operator'),
    sourceToken('"SUITE"', 'string')
  ),
  plainLine('python-empty-3'),
  sourceLine(
    'python-init',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' __init__', 'function'),
    sourceToken('(self) ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'python-client',
    'setting',
    sourceToken('        self.client', 'property'),
    sourceToken(': ', 'operator'),
    sourceToken('SimulatorClient', 'type'),
    sourceToken(' | ', 'operator'),
    sourceToken('None', 'type'),
    sourceToken(' = ', 'operator'),
    sourceToken('None', 'python-keyword')
  ),
  sourceLine(
    'python-response',
    'setting',
    sourceToken('        self.response_status', 'property'),
    sourceToken(': ', 'operator'),
    sourceToken('str', 'type'),
    sourceToken(' | ', 'operator'),
    sourceToken('None', 'type'),
    sourceToken(' = ', 'operator'),
    sourceToken('None', 'python-keyword')
  ),
  plainLine('python-empty-4'),
  sourceLine(
    'connect',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' simulator_connection_is_open', 'function'),
    sourceToken('(self) ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'connect-client',
    'code',
    sourceToken('        self.client', 'property'),
    sourceToken(' = ', 'operator'),
    sourceToken('SimulatorClient', 'type'),
    sourceToken('(', 'operator'),
    sourceToken('host', 'argument'),
    sourceToken('=', 'operator'),
    sourceToken('"simulator"', 'string'),
    sourceToken(', ', 'plain'),
    sourceToken('port', 'argument'),
    sourceToken('=', 'operator'),
    sourceToken('9001', 'string'),
    sourceToken(')', 'operator')
  ),
  sourceLine(
    'connect-call',
    'code',
    sourceToken('        self.client', 'property'),
    sourceToken('.connect', 'function'),
    sourceToken('()', 'operator')
  ),
  plainLine('python-empty-5'),
  sourceLine(
    'start-session',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' test_session_is_started', 'function'),
    sourceToken('(self, test_id', 'plain'),
    sourceToken(': ', 'operator'),
    sourceToken('str', 'type'),
    sourceToken(') ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'session-send',
    'code',
    sourceToken('        self._require_client', 'function'),
    sourceToken('().send(', 'operator'),
    sourceToken('"START_TEST"', 'string'),
    sourceToken(', {', 'operator'),
    sourceToken('"test_id"', 'string'),
    sourceToken(': test_id})', 'operator')
  ),
  plainLine('python-empty-6'),
  sourceLine(
    'send-health',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' system_health_is_requested', 'function'),
    sourceToken('(self) ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'health-send',
    'code',
    sourceToken('        client', 'property'),
    sourceToken(' = ', 'operator'),
    sourceToken('self._require_client', 'function'),
    sourceToken('()', 'operator')
  ),
  sourceLine(
    'health-request',
    'code',
    sourceToken('        client.send(', 'function'),
    sourceToken('"READ_HEALTH_STATUS"', 'string'),
    sourceToken(', {})', 'operator')
  ),
  sourceLine(
    'health-receive',
    'code',
    sourceToken('        self.response_status', 'property'),
    sourceToken(' = ', 'operator'),
    sourceToken('client.receive', 'function'),
    sourceToken('()[', 'operator'),
    sourceToken('"status"', 'string'),
    sourceToken(']', 'operator')
  ),
  plainLine('python-empty-7'),
  sourceLine(
    'assert-ready',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' sut_response_status_should_be', 'function'),
    sourceToken('(self, expected_status', 'plain'),
    sourceToken(': ', 'operator'),
    sourceToken('str', 'type'),
    sourceToken(') ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'assert-line',
    'code',
    sourceToken('        assert', 'python-keyword'),
    sourceToken(' self.response_status ', 'property'),
    sourceToken('==', 'operator'),
    sourceToken(' expected_status', 'argument')
  ),
  plainLine('python-empty-8'),
  sourceLine(
    'coffee-log',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' test_note_is_logged', 'function'),
    sourceToken('(self, note', 'plain'),
    sourceToken(': ', 'operator'),
    sourceToken('str', 'type'),
    sourceToken(') ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'log-line',
    'code',
    sourceToken('        print', 'function'),
    sourceToken('(note)', 'operator')
  ),
  plainLine('python-empty-9'),
  sourceLine(
    'close',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' close_test_session', 'function'),
    sourceToken('(self) ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'close-guard',
    'code',
    sourceToken('        if', 'python-keyword'),
    sourceToken(' self.client ', 'property'),
    sourceToken('is not', 'python-keyword'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'close-call',
    'code',
    sourceToken('            self.client', 'property'),
    sourceToken('.close', 'function'),
    sourceToken('()', 'operator')
  ),
  plainLine('python-empty-10'),
  sourceLine(
    'require',
    'keyword',
    sourceToken('    def', 'python-keyword'),
    sourceToken(' _require_client', 'function'),
    sourceToken('(self) ', 'plain'),
    sourceToken('->', 'operator'),
    sourceToken(' SimulatorClient', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'require-guard',
    'code',
    sourceToken('        if', 'python-keyword'),
    sourceToken(' self.client ', 'property'),
    sourceToken('is', 'python-keyword'),
    sourceToken(' None', 'type'),
    sourceToken(':', 'operator')
  ),
  sourceLine(
    'require-error',
    'code',
    sourceToken('            raise', 'python-keyword'),
    sourceToken(' RuntimeError', 'type'),
    sourceToken('(', 'operator'),
    sourceToken('"Simulator client is not connected"', 'string'),
    sourceToken(')', 'operator')
  ),
  sourceLine(
    'require-return',
    'code',
    sourceToken('        return', 'python-keyword'),
    sourceToken(' self.client', 'property')
  )
];

export const STANDARD_EXECUTION_STEPS: readonly TestExecutionStep[] = [
  {
    state: 'starting',
    delayMs: 700,
    terminalLines: [
      line(
        'suite-separator-open',
        '==============================================================================',
        'structure'
      ),
      line('suite-name', 'Embedded System Verification', 'structure'),
      line(
        'test-separator-open',
        '==============================================================================',
        'structure'
      ),
      line('test-title', ROBOT_TEST_TITLE, 'structure'),
      line('test-start', '[ INFO ] Starting BDD scenario T01-TC01', 'info')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'test-case' },
    status: 'Starting T01-TC01',
    communicationStage: 'Robot → Python'
  },
  {
    state: 'connecting',
    delayMs: 900,
    terminalLines: [
      line('bdd-given', '[ INFO ] GIVEN Simulator Connection Is Open', 'info'),
      line('connection-start', '[ INFO ] client.py connecting to simulator:9001', 'transport'),
      line('connection-established', '[ INFO ] Fictional TCP connection established', 'transport')
    ],
    activeFile: 'python',
    activeSourceLines: { robot: 'connect', python: 'connect' },
    status: 'Running GIVEN Simulator Connection Is Open',
    communicationStage: 'Python → Simulator'
  },
  {
    state: 'session-start',
    delayMs: 750,
    terminalLines: [
      line('bdd-session', '[ INFO ] AND Test Session Is Started: T01-TC01', 'info'),
      line(
        'start-test',
        '[ INFO ] TX client.py → C++ Simulator: START_TEST {"test_id":"T01-TC01"}',
        'transport'
      )
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'start-session', python: 'start-session' },
    status: 'Running AND Test Session Is Started',
    communicationStage: 'Python → Simulator'
  },
  {
    state: 'requesting',
    delayMs: 850,
    terminalLines: [
      line('bdd-request', '[ INFO ] WHEN System Health Is Requested', 'info'),
      line('health-request', '[ INFO ] TX Simulator → SUT: READ_HEALTH_STATUS', 'transport')
    ],
    activeFile: 'python',
    activeSourceLines: { robot: 'send-health', python: 'send-health' },
    status: 'Running WHEN System Health Is Requested',
    communicationStage: 'Simulator → SUT'
  },
  {
    state: 'firmware-read',
    delayMs: 1050,
    terminalLines: [
      line('firmware-request-info', '[ INFO ] SUT requesting status from firmware', 'info'),
      line('firmware-ready', '[ INFO ] Firmware response: READY', 'transport')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'send-health', python: 'send-health' },
    status: 'Waiting for the firmware-backed response',
    communicationStage: 'SUT → Firmware'
  },
  {
    state: 'receiving',
    delayMs: 900,
    terminalLines: [
      line('sut-response', '[ INFO ] RX SUT → Simulator: STATUS_READY', 'transport'),
      line(
        'simulator-response',
        '[ INFO ] RX Simulator → client.py: {"status":"READY"}',
        'transport'
      ),
      line('client-response', '[ INFO ] client.py → keywords.py → Robot Framework', 'info')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'send-health', python: 'send-health' },
    status: 'Receiving READY from the fictional simulator',
    communicationStage: 'Response → Robot'
  },
  {
    state: 'asserting',
    delayMs: 750,
    terminalLines: [
      line('bdd-then', '[ INFO ] THEN SUT Response Status Should Be: READY', 'info'),
      line('assertion', '[ INFO ] Assertion passed: READY == READY', 'assertion')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'assert-ready', python: 'assert-ready' },
    status: 'Validating READY == READY',
    communicationStage: 'Response → Robot'
  },
  {
    state: 'logging',
    delayMs: 550,
    terminalLines: [
      line('bdd-log', '[ INFO ] AND Test Note Is Logged', 'info'),
      line('awake-note', '[ INFO ] The SUT is awake. Engineering may proceed.', 'info')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'coffee-log', python: 'coffee-log' },
    status: 'Recording the final test note',
    communicationStage: 'Response → Robot'
  },
  {
    state: 'closing',
    delayMs: 450,
    terminalLines: [
      line('close-session', '[ INFO ] Closing the fictional simulator client', 'info')
    ],
    activeFile: 'robot',
    activeSourceLines: { robot: 'teardown', python: 'close' },
    status: 'Closing the fictional test session',
    communicationStage: 'Robot → Python'
  },
  {
    state: 'passed',
    delayMs: 650,
    terminalLines: [
      line('test-pass', '| PASS |', 'success'),
      line(
        'test-separator-close',
        '------------------------------------------------------------------------------',
        'structure'
      ),
      line('suite-pass', 'Embedded System Verification | PASS |', 'success'),
      line('summary', '1 test, 1 passed, 0 failed', 'success'),
      line(
        'suite-separator-close',
        '==============================================================================',
        'structure'
      ),
      line('output-path', 'Output:  /portfolio/output.xml', 'path'),
      line('log-path', 'Log:     /portfolio/log.html', 'path'),
      line('report-path', 'Report:  /portfolio/report.html', 'path')
    ],
    activeFile: 'robot',
    activeSourceLines: {},
    status: '1 test passed',
    communicationStage: 'Response → Robot'
  }
];

const FAULT_WARNING_STEP: TestExecutionStep = {
  state: 'fault-warning',
  delayMs: 700,
  terminalLines: [
    line('fault-warning', '[ WARN ] No response received within the coffee timeout', 'warning')
  ],
  activeFile: 'robot',
  activeSourceLines: { robot: 'send-health', python: 'send-health' },
  status: 'A harmless fictional timeout was injected',
  communicationStage: 'Simulator → SUT'
};

const RETRY_STEP: TestExecutionStep = {
  state: 'retrying',
  delayMs: 750,
  terminalLines: [
    line('fault-retry', '[ INFO ] Retrying once with the same controlled stimulus', 'warning'),
    line(
      'fault-recovered',
      '[ INFO ] Transient drama detected. Deterministic result restored.',
      'info'
    )
  ],
  activeFile: 'robot',
  activeSourceLines: { robot: 'send-health', python: 'send-health' },
  status: 'The controlled retry restored the demonstration',
  communicationStage: 'Simulator → SUT'
};

export const FAULT_RECOVERY_STEPS: readonly TestExecutionStep[] = [
  ...STANDARD_EXECUTION_STEPS.slice(0, 4),
  FAULT_WARNING_STEP,
  RETRY_STEP,
  ...STANDARD_EXECUTION_STEPS.slice(4)
];

const idleLine = line('command', ROBOT_TEST_COMMAND, 'command');

export function buildTerminalLog(
  steps: readonly TestExecutionStep[] = STANDARD_EXECUTION_STEPS
): readonly TerminalLine[] {
  return [idleLine, ...steps.flatMap((step) => step.terminalLines)];
}

export function selectExecutionPlan({
  reducedMotion = false,
  mode = 'standard'
}: ExecutionPlanOptions = {}): readonly TestExecutionStep[] {
  const steps = mode === 'fault-recovery' ? FAULT_RECOVERY_STEPS : STANDARD_EXECUTION_STEPS;
  if (!reducedMotion) return steps;

  const finalStep = steps.at(-1);
  if (!finalStep) return [];

  return [
    {
      ...finalStep,
      delayMs: 0,
      terminalLines: steps.flatMap((step) => step.terminalLines),
      activeFile: 'robot',
      activeSourceLines: {},
      status: '1 test passed with reduced motion enabled'
    }
  ];
}

function createIdleSnapshot(): TestExecutionSnapshot {
  return {
    state: 'idle',
    mode: 'standard',
    terminalLines: [idleLine],
    activeFile: 'robot',
    activeSourceLines: {},
    status: 'Ready',
    communicationStage: 'Robot → Python',
    running: false,
    complete: false
  };
}

function cloneSnapshot(snapshot: TestExecutionSnapshot): TestExecutionSnapshot {
  return {
    ...snapshot,
    terminalLines: [...snapshot.terminalLines],
    activeSourceLines: { ...snapshot.activeSourceLines }
  };
}

export function createRobotTestExecutionController({
  onSnapshot,
  onComplete,
  delayScale = 1
}: RobotTestExecutionControllerOptions): RobotTestExecutionController {
  let snapshot = createIdleSnapshot();
  let plan: readonly TestExecutionStep[] = [];
  let stepIndex = 0;
  let pendingTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const safeDelayScale = Number.isFinite(delayScale) ? Math.max(0, delayScale) : 1;

  const clearPendingTimer = (): void => {
    if (pendingTimer === undefined) return;
    globalThis.clearTimeout(pendingTimer);
    pendingTimer = undefined;
  };

  const emit = (): void => {
    if (!disposed) onSnapshot(cloneSnapshot(snapshot));
  };

  const finish = (): void => {
    if (disposed || !snapshot.running) return;
    pendingTimer = undefined;
    snapshot = {
      ...snapshot,
      state: 'passed',
      activeFile: 'robot',
      activeSourceLines: {},
      status:
        snapshot.mode === 'fault-recovery'
          ? '1 test passed after one controlled retry'
          : '1 test passed',
      communicationStage: 'Response → Robot',
      running: false,
      complete: true
    };
    emit();
    onComplete?.(cloneSnapshot(snapshot));
  };

  const advance = (): void => {
    if (disposed || !snapshot.running) return;
    const step = plan[stepIndex];
    if (!step) {
      finish();
      return;
    }

    snapshot = {
      ...snapshot,
      state: step.state,
      terminalLines: [...snapshot.terminalLines, ...step.terminalLines],
      activeFile: step.activeFile,
      activeSourceLines: { ...(step.activeSourceLines ?? {}) },
      status: step.status,
      communicationStage: step.communicationStage
    };
    emit();
    stepIndex += 1;

    const delay = Math.round(step.delayMs * safeDelayScale);
    if (delay === 0) {
      advance();
      return;
    }
    pendingTimer = globalThis.setTimeout(advance, delay);
  };

  const reset = (): void => {
    if (disposed) return;
    clearPendingTimer();
    if (snapshot.state !== 'idle') {
      snapshot = {
        ...snapshot,
        state: 'resetting',
        activeFile: 'robot',
        activeSourceLines: {},
        status: 'Resetting the simulated test bench',
        communicationStage: 'Robot → Python',
        running: false,
        complete: false
      };
      emit();
    }
    plan = [];
    stepIndex = 0;
    snapshot = createIdleSnapshot();
    emit();
  };

  return {
    start(options = {}) {
      if (disposed || snapshot.running) return false;
      if (snapshot.complete) reset();

      const mode = options.mode ?? 'standard';
      plan = selectExecutionPlan({
        mode,
        reducedMotion: options.reducedMotion ?? false
      });
      stepIndex = 0;
      snapshot = {
        ...createIdleSnapshot(),
        mode,
        running: true,
        status: `Running ${ROBOT_TEST_ID}`
      };
      advance();
      return true;
    },
    completeNow() {
      if (disposed || !snapshot.running) return false;
      clearPendingTimer();
      const completePlan =
        snapshot.mode === 'fault-recovery' ? FAULT_RECOVERY_STEPS : STANDARD_EXECUTION_STEPS;
      snapshot = {
        state: 'passed',
        mode: snapshot.mode,
        terminalLines: buildTerminalLog(completePlan),
        activeFile: 'robot',
        activeSourceLines: {},
        status:
          snapshot.mode === 'fault-recovery'
            ? '1 test passed after one controlled retry'
            : '1 test passed',
        communicationStage: 'Response → Robot',
        running: false,
        complete: true
      };
      emit();
      onComplete?.(cloneSnapshot(snapshot));
      return true;
    },
    reset,
    dispose() {
      if (disposed) return;
      clearPendingTimer();
      disposed = true;
    },
    getSnapshot() {
      return cloneSnapshot(snapshot);
    }
  };
}
