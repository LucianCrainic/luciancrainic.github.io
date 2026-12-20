import { firstTestName, highlightRobot, type RobotToken } from '@/lib/robot-highlight';

const kinds = (line: RobotToken[]) =>
  line.filter((token) => token.kind !== 'space').map((token) => [token.kind, token.text]);

const SOURCE = `*** Settings ***
Library    SensorLibrary.py

*** Test Cases ***
T01 Power-On BIT Reports Healthy
    [Tags]    bit    smoke
    # Arrange the sensor.
    Power On Sensor
    \${status}=    Run Power-On BIT    timeout=\${limit}
    ...    retries=2
    Should Be Equal    \${status}    PASS
`;

describe('Robot Framework highlighting', () => {
  const lines = highlightRobot(SOURCE);

  it('keeps one token list per source line and preserves the text', () => {
    expect(lines).toHaveLength(11);
    expect(lines.map((line) => line.map((token) => token.text).join(''))).toEqual(
      SOURCE.trimEnd().split('\n')
    );
  });

  it('marks headers, settings, names, and comments', () => {
    expect(kinds(lines[0]!)).toEqual([['header', '*** Settings ***']]);
    expect(kinds(lines[1]!)).toEqual([
      ['setting', 'Library'],
      ['argument', 'SensorLibrary.py']
    ]);
    expect(lines[2]).toEqual([]);
    expect(kinds(lines[4]!)).toEqual([['name', 'T01 Power-On BIT Reports Healthy']]);
    expect(kinds(lines[5]!)).toEqual([
      ['setting', '[Tags]'],
      ['argument', 'bit'],
      ['argument', 'smoke']
    ]);
    expect(kinds(lines[6]!)).toEqual([['comment', '# Arrange the sensor.']]);
  });

  it('separates assignments, keyword calls, arguments, and embedded variables', () => {
    expect(kinds(lines[7]!)).toEqual([['keyword', 'Power On Sensor']]);
    expect(kinds(lines[8]!)).toEqual([
      ['variable', '${status}='],
      ['keyword', 'Run Power-On BIT'],
      ['argument', 'timeout='],
      ['variable', '${limit}']
    ]);
    expect(kinds(lines[9]!)).toEqual([
      ['operator', '...'],
      ['argument', 'retries=2']
    ]);
    expect(kinds(lines[10]!)).toEqual([
      ['keyword', 'Should Be Equal'],
      ['variable', '${status}'],
      ['argument', 'PASS']
    ]);
  });

  it('finds the first test name for the run summary', () => {
    expect(firstTestName(SOURCE)).toBe('T01 Power-On BIT Reports Healthy');
    expect(firstTestName('*** Keywords ***\nHelper\n    No Operation')).toBeNull();
  });
});
