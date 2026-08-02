import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  buildTerminalLog,
  createRobotTestExecutionController,
  FAULT_RECOVERY_STEPS,
  PYTHON_KEYWORD_SOURCE,
  ROBOT_TEST_COMMAND,
  ROBOT_TEST_SOURCE,
  selectExecutionPlan,
  STANDARD_EXECUTION_STEPS,
  type TestExecutionSnapshot,
  type TestExecutionState
} from '@/lib/robot-test-execution';

describe('Robot Framework test execution model', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('keeps the standard execution in the expected state order and duration', () => {
    expect(STANDARD_EXECUTION_STEPS.map((step) => step.state)).toEqual([
      'starting',
      'connecting',
      'session-start',
      'requesting',
      'firmware-read',
      'receiving',
      'asserting',
      'logging',
      'closing',
      'passed'
    ]);

    const duration = STANDARD_EXECUTION_STEPS.reduce((sum, step) => sum + step.delayMs, 0);
    expect(duration).toBeGreaterThanOrEqual(6_000);
    expect(duration).toBeLessThanOrEqual(9_000);
  });

  test('generates the complete Robot-inspired terminal log in order', () => {
    const log = buildTerminalLog().map((entry) => entry.text);

    expect(log[0]).toBe(ROBOT_TEST_COMMAND);
    const expectedFragments = [
      'GIVEN Simulator Connection Is Open',
      'client.py connecting to simulator:9001',
      'AND Test Session Is Started',
      'START_TEST',
      'WHEN System Health Is Requested',
      'READ_HEALTH_STATUS',
      'Firmware response: READY',
      '{"status":"READY"}',
      'THEN SUT Response Status Should Be',
      'Assertion passed: READY == READY',
      'AND Test Note Is Logged',
      '| PASS |',
      '1 test, 1 passed, 0 failed',
      '/portfolio/output.xml'
    ];
    const indices = expectedFragments.map((fragment) =>
      log.findIndex((entry) => entry.includes(fragment))
    );

    expect(indices.every((index) => index >= 0)).toBe(true);
    expect(indices).toEqual([...indices].sort((left, right) => left - right));
  });

  test('pairs a valid Robot procedure with a local-only Python keyword example', () => {
    const robotSource = ROBOT_TEST_SOURCE.map((entry) => entry.text).join('\n');
    const pythonSource = PYTHON_KEYWORD_SOURCE.map((entry) => entry.text).join('\n');

    expect(robotSource).toContain('*** Settings ***');
    expect(robotSource).toContain('Library           keywords.EmbeddedSystemKeywords');
    expect(robotSource).toContain('T01-TC01 Verify SUT Responds Before Coffee Timeout');
    expect(robotSource).not.toContain('[Tags]');
    expect(robotSource).not.toContain('bdd    embedded    portfolio');
    expect(robotSource).toContain('Given Simulator Connection Is Open');
    expect(robotSource).toContain('And Test Session Is Started    ${TEST_ID}');
    expect(robotSource).toContain('When System Health Is Requested');
    expect(robotSource).toContain('Then SUT Response Status Should Be    ${EXPECTED_STATUS}');
    expect(robotSource).toContain(
      'And Test Note Is Logged    The SUT is awake. Engineering may proceed.'
    );

    expect(pythonSource).toContain('from client import SimulatorClient');
    expect(pythonSource).toContain('ROBOT_LIBRARY_SCOPE = "SUITE"');
    expect(pythonSource).toContain('def simulator_connection_is_open(self) -> None:');
    expect(pythonSource).toContain('def test_session_is_started(self, test_id: str) -> None:');
    expect(pythonSource).toContain('def system_health_is_requested(self) -> None:');
    expect(pythonSource).toContain(
      'def sut_response_status_should_be(self, expected_status: str) -> None:'
    );
    expect(pythonSource).toContain('def test_note_is_logged(self, note: str) -> None:');
    expect(pythonSource).toContain('def close_test_session(self) -> None:');
    expect(pythonSource).toContain('.send("READ_HEALTH_STATUS", {})');
    expect(pythonSource).toContain('self.response_status = client.receive()["status"]');
    expect(pythonSource).toContain('assert self.response_status == expected_status');
    expect(pythonSource).not.toMatch(
      /(?:import socket|from socket|import requests|import websocket|import subprocess)/
    );
  });

  test('prevents overlapping executions and completes only once', () => {
    const states: TestExecutionState[] = [];
    const onComplete = vi.fn();
    let previousState: TestExecutionState | undefined;
    const controller = createRobotTestExecutionController({
      onSnapshot(snapshot) {
        if (snapshot.state !== previousState) states.push(snapshot.state);
        previousState = snapshot.state;
      },
      onComplete
    });

    expect(controller.start()).toBe(true);
    expect(controller.start()).toBe(false);
    vi.runAllTimers();

    expect(states).toEqual(STANDARD_EXECUTION_STEPS.map((step) => step.state));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot()).toMatchObject({
      state: 'passed',
      running: false,
      complete: true
    });
  });

  test('reset cancels pending work and restores the idle command', () => {
    const onComplete = vi.fn();
    const controller = createRobotTestExecutionController({
      onSnapshot: vi.fn(),
      onComplete
    });

    controller.start();
    vi.advanceTimersByTime(700);
    expect(controller.getSnapshot().state).toBe('connecting');
    controller.reset();
    vi.runAllTimers();

    expect(controller.getSnapshot()).toMatchObject({
      state: 'idle',
      terminalLines: [{ id: 'command', text: ROBOT_TEST_COMMAND }],
      activeFile: 'robot',
      running: false,
      complete: false
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  test('the successful final state contains the assertion and Robot summary', () => {
    let finalSnapshot: TestExecutionSnapshot | undefined;
    const controller = createRobotTestExecutionController({
      onSnapshot(snapshot) {
        finalSnapshot = snapshot;
      }
    });

    controller.start();
    vi.runAllTimers();

    expect(finalSnapshot).toBeDefined();
    expect(finalSnapshot?.state).toBe('passed');
    expect(finalSnapshot?.complete).toBe(true);
    expect(finalSnapshot?.terminalLines.map((entry) => entry.text).join('\n')).toContain(
      'Assertion passed: READY == READY'
    );
    expect(finalSnapshot?.terminalLines.map((entry) => entry.text).join('\n')).toContain(
      '1 test, 1 passed, 0 failed'
    );
  });

  test('the optional fault path recovers deterministically before passing', () => {
    const log = buildTerminalLog(FAULT_RECOVERY_STEPS).map((entry) => entry.text);
    const warningIndex = log.findIndex((entry) => entry.includes('coffee timeout'));
    const retryIndex = log.findIndex((entry) => entry.includes('Retrying once'));
    const restoredIndex = log.findIndex((entry) => entry.includes('Deterministic result restored'));
    const passIndex = log.findIndex((entry) => entry === '| PASS |');

    expect(warningIndex).toBeGreaterThan(0);
    expect(retryIndex).toBeGreaterThan(warningIndex);
    expect(restoredIndex).toBeGreaterThan(retryIndex);
    expect(passIndex).toBeGreaterThan(restoredIndex);

    const controller = createRobotTestExecutionController({ onSnapshot: vi.fn() });
    controller.start({ mode: 'fault-recovery' });
    vi.runAllTimers();
    expect(controller.getSnapshot()).toMatchObject({
      state: 'passed',
      mode: 'fault-recovery',
      complete: true
    });
  });

  test('reduced motion selects one immediate complete state with the full log', () => {
    const reducedPlan = selectExecutionPlan({ reducedMotion: true });
    expect(reducedPlan).toHaveLength(1);
    expect(reducedPlan[0]).toMatchObject({
      state: 'passed',
      delayMs: 0,
      activeFile: 'robot',
      activeSourceLines: {}
    });

    const onComplete = vi.fn();
    const controller = createRobotTestExecutionController({
      onSnapshot: vi.fn(),
      onComplete
    });
    controller.start({ reducedMotion: true });

    expect(controller.getSnapshot()).toMatchObject({
      state: 'passed',
      running: false,
      complete: true
    });
    expect(controller.getSnapshot().terminalLines).toEqual(buildTerminalLog());
    expect(vi.getTimerCount()).toBe(0);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  test('maps BDD steps to Python briefly and exposes structured syntax tokens', () => {
    expect(STANDARD_EXECUTION_STEPS.map((step) => step.activeFile)).toEqual([
      'robot',
      'python',
      'robot',
      'python',
      'robot',
      'robot',
      'robot',
      'robot',
      'robot',
      'robot'
    ]);

    expect(STANDARD_EXECUTION_STEPS.find((step) => step.state === 'connecting')).toMatchObject({
      activeSourceLines: { robot: 'connect', python: 'connect' }
    });
    expect(STANDARD_EXECUTION_STEPS.find((step) => step.state === 'requesting')).toMatchObject({
      activeSourceLines: { robot: 'send-health', python: 'send-health' }
    });
    expect(STANDARD_EXECUTION_STEPS.find((step) => step.state === 'asserting')).toMatchObject({
      activeSourceLines: { robot: 'assert-ready' }
    });
    expect(STANDARD_EXECUTION_STEPS.every((step) => !('completedSourceLines' in step))).toBe(true);

    const robotTokenTones = new Set(
      ROBOT_TEST_SOURCE.flatMap((entry) => entry.tokens.map((token) => token.tone))
    );
    const pythonTokenTones = new Set(
      PYTHON_KEYWORD_SOURCE.flatMap((entry) => entry.tokens.map((token) => token.tone))
    );
    expect([...robotTokenTones]).toEqual(
      expect.arrayContaining([
        'section',
        'setting',
        'gherkin',
        'keyword',
        'variable',
        'argument',
        'comment',
        'string'
      ])
    );
    expect([...pythonTokenTones]).toEqual(
      expect.arrayContaining([
        'python-keyword',
        'type',
        'function',
        'string',
        'property',
        'operator'
      ])
    );
    for (const source of [ROBOT_TEST_SOURCE, PYTHON_KEYWORD_SOURCE]) {
      for (const entry of source) {
        expect(entry.tokens.map((token) => token.text).join('')).toBe(entry.text);
      }
    }
  });

  test('replay clears prior terminal and line state before the new run advances', () => {
    const snapshots: TestExecutionSnapshot[] = [];
    const controller = createRobotTestExecutionController({
      onSnapshot(snapshot) {
        snapshots.push(snapshot);
      }
    });

    controller.start();
    vi.runAllTimers();
    const firstLogLength = controller.getSnapshot().terminalLines.length;
    expect(controller.getSnapshot().complete).toBe(true);

    expect(controller.start()).toBe(true);
    const replayStart = controller.getSnapshot();
    expect(replayStart.terminalLines.length).toBeLessThan(firstLogLength);
    expect(replayStart.state).toBe('starting');
    expect(replayStart.activeFile).toBe('robot');
    expect(replayStart.activeSourceLines).toEqual({ robot: 'test-case' });
    expect(replayStart).not.toHaveProperty('completedSourceLines');
    vi.runAllTimers();
    expect(controller.getSnapshot().complete).toBe(true);
    expect(snapshots.filter((snapshot) => snapshot.state === 'passed')).toHaveLength(4);
  });

  test('complete-now and disposal both stop the pending timer safely', () => {
    const onComplete = vi.fn();
    const controller = createRobotTestExecutionController({
      onSnapshot: vi.fn(),
      onComplete
    });

    controller.start();
    expect(controller.completeNow()).toBe(true);
    expect(controller.completeNow()).toBe(false);
    vi.runAllTimers();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().complete).toBe(true);

    controller.reset();
    controller.start();
    controller.dispose();
    vi.runAllTimers();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
