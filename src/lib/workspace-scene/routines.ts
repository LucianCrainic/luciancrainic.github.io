/**
 * DOM-free and three.js-free choreography for the workspace scene: looping tracks for Lucian, the
 * cats, and the home chair, plus the office lab's state.
 *
 * Kept apart from `timeline.ts` because the tracks are built at module load; only the lazily
 * loaded renderer chunk imports this module, so none of it reaches the first paint.
 */
import { clamp01, easeInOutSine } from '../pixel-scene/motion';

/* -------------------------------------------------------------------------------------------- */
/* Tracks: keyframed movement for Lucian, the cats, and the furniture they use                  */
/* -------------------------------------------------------------------------------------------- */

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
}

export interface TrackStart extends TrackPoint {
  /** Rotation around the vertical axis; 0 faces +z. */
  heading: number;
}

export interface TrackStep<Action extends string> {
  action: Action;
  /** Seconds the step lasts. */
  duration: number;
  /** Where the step ends. Omitted coordinates keep their previous value; no `to` holds still. */
  to?: { x?: number; y?: number; z?: number };
  /** Heading to face. Defaults to the direction of travel, or the previous heading when holding. */
  face?: number;
  /** Peak height of a jump arc added on top of the straight line. */
  arc?: number;
}

interface TrackSegment<Action extends string> {
  action: Action;
  index: number;
  start: number;
  duration: number;
  from: TrackPoint;
  to: TrackPoint;
  headingFrom: number;
  headingTo: number;
  arc: number;
}

export interface Track<Action extends string> {
  readonly duration: number;
  readonly segments: readonly TrackSegment<Action>[];
}

export interface TrackPose<Action extends string> extends TrackPoint {
  heading: number;
  action: Action;
  /** Seconds since the current step started, for gait and idle animation. */
  actionTime: number;
  /** Progress through the current step, from 0 to 1. */
  progress: number;
  /** Index of the current step, to tell repeated actions apart. */
  step: number;
}

/** Seconds a character takes to turn towards a new heading at the start of a step. */
export const TURN_DURATION = 0.35;

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

export const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Heading that faces from one floor point towards another. */
export const headingTowards = (
  from: { x: number; z: number },
  to: { x: number; z: number }
): number => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * Compiles a looping list of steps. Each step starts where the previous one ended, so a track
 * only describes where a character goes next; the last step must lead back to the start.
 */
export function createTrack<Action extends string>(
  start: TrackStart,
  steps: readonly TrackStep<Action>[]
): Track<Action> {
  const segments: TrackSegment<Action>[] = [];
  let position: TrackPoint = { x: start.x, y: start.y, z: start.z };
  let heading = start.heading;
  let time = 0;

  steps.forEach((step, index) => {
    const to: TrackPoint = {
      x: step.to?.x ?? position.x,
      y: step.to?.y ?? position.y,
      z: step.to?.z ?? position.z
    };
    const moving = Math.hypot(to.x - position.x, to.z - position.z) > 1e-6;
    const headingTo = step.face ?? (moving ? headingTowards(position, to) : heading);
    segments.push({
      action: step.action,
      index,
      start: time,
      duration: step.duration,
      from: position,
      to,
      headingFrom: heading,
      headingTo,
      arc: step.arc ?? 0
    });
    position = to;
    heading = headingTo;
    time += step.duration;
  });

  return { duration: time, segments };
}

export function getTrackPose<Action extends string>(
  track: Track<Action>,
  time: number
): TrackPose<Action> {
  const loop = track.duration;
  const t = loop > 0 ? ((time % loop) + loop) % loop : 0;
  const segment =
    track.segments.find((candidate) => t < candidate.start + candidate.duration) ??
    track.segments[track.segments.length - 1];
  if (!segment) throw new Error('A track needs at least one step.');

  const actionTime = clamp01((t - segment.start) / segment.duration) * segment.duration;
  const progress = segment.duration > 0 ? actionTime / segment.duration : 1;
  const turnTime = Math.min(TURN_DURATION, segment.duration / 2);
  const turn = turnTime > 0 ? easeInOutSine(clamp01(actionTime / turnTime)) : 1;
  const { from, to } = segment;

  return {
    x: lerp(from.x, to.x, progress),
    y: lerp(from.y, to.y, progress) + segment.arc * Math.sin(Math.PI * progress),
    z: lerp(from.z, to.z, progress),
    heading: wrapAngle(
      segment.headingFrom + wrapAngle(segment.headingTo - segment.headingFrom) * turn
    ),
    action: segment.action,
    actionTime,
    progress,
    step: segment.index
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Lucian's routines                                                                             */
/* -------------------------------------------------------------------------------------------- */

export type HeroAction =
  | 'type'
  | 'idle'
  | 'walk'
  | 'desk-down'
  | 'desk-up'
  | 'sit-down'
  | 'type-seated'
  | 'stand-up'
  | 'play'
  | 'lab'
  | 'eat';

export type CatAction = 'sleep' | 'stretch' | 'stand' | 'walk' | 'jump' | 'sit' | 'perch' | 'paw';

/** Where Lucian stands at the shared standing desk in both rooms. */
export const HERO_DESK_SPOT = { x: 0.28, z: -1.6 } as const;
/** How far the electric standing desk travels down when Lucian sits at it. */
export const DESK_TRAVEL = 0.26;
/** How far the hips drop to sit on a seat 0.49 m high. */
export const SEAT_DROP = 0.42;

const DESK_START: TrackStart = { ...HERO_DESK_SPOT, y: 0, heading: Math.PI };

/** Floor positions used by the home routine. The cat tree stands at (-2.45, 1.75). */
export const HOME_SPOTS = {
  chairParked: { x: 0.28, z: -1.15 },
  chairSeated: { x: 0.28, z: -1.38 },
  /** Gap between the desk and the cat bed that keeps Lucian clear of the chair. */
  aisle: { x: -0.4, z: -1.45 },
  play: { x: -1.6, z: 1.2 },
  /** Lower platform of the cat tree. */
  perch: { x: -2.25, y: 0.98, z: 1.66 },
  treeBase: { x: -2.0, z: 1.35 },
  belowPerch: { x: -1.85, z: 1.6 },
  /** Floor beside Lucian's free hand while he crouches to play. */
  pet: { x: -2.12, z: 1.2 },
  catBed: { x: -2.35, y: 0.16, z: -0.48 },
  besideBed: { x: -2.05, z: -0.15 }
} as const;

export const HOME_HERO_TRACK = createTrack<HeroAction>(DESK_START, [
  { action: 'type', duration: 14 },
  { action: 'desk-down', duration: 1.6 },
  { action: 'sit-down', duration: 1, to: HOME_SPOTS.chairSeated, face: Math.PI },
  { action: 'type-seated', duration: 11.4 },
  { action: 'stand-up', duration: 1, to: HERO_DESK_SPOT, face: Math.PI },
  { action: 'desk-up', duration: 1.6 },
  { action: 'walk', duration: 0.9, to: HOME_SPOTS.aisle },
  { action: 'walk', duration: 3, to: HOME_SPOTS.play },
  { action: 'idle', duration: 0.5, face: headingTowards(HOME_SPOTS.play, HOME_SPOTS.perch) },
  { action: 'play', duration: 12 },
  { action: 'walk', duration: 3, to: HOME_SPOTS.aisle },
  { action: 'walk', duration: 0.9, to: HERO_DESK_SPOT },
  { action: 'idle', duration: 0.5, face: Math.PI },
  { action: 'type', duration: 12.6 }
]);

/** The bigger cat sleeps until Lucian comes to play, then joins him on the floor. */
export const HOME_SLEEPY_CAT_TRACK = createTrack<CatAction>(
  { ...HOME_SPOTS.catBed, heading: 2.3 },
  [
    { action: 'sleep', duration: 35 },
    { action: 'stretch', duration: 2 },
    { action: 'jump', duration: 0.5, to: { ...HOME_SPOTS.besideBed, y: 0 }, arc: 0.15 },
    { action: 'walk', duration: 3, to: HOME_SPOTS.pet },
    { action: 'paw', duration: 7, face: headingTowards(HOME_SPOTS.pet, HOME_SPOTS.play) },
    { action: 'walk', duration: 3, to: HOME_SPOTS.besideBed },
    { action: 'jump', duration: 0.5, to: HOME_SPOTS.catBed, arc: 0.15 },
    { action: 'stand', duration: 1, face: 2.3 },
    { action: 'sleep', duration: 12 }
  ]
);

/** The smaller cat wanders the rug, then climbs the cat tree to play with the wand toy. */
export const HOME_CURIOUS_CAT_TRACK = createTrack<CatAction>(
  { x: 1.45, y: 0, z: 0.75, heading: -2.2 },
  [
    { action: 'sit', duration: 5 },
    { action: 'walk', duration: 4, to: { x: -0.55, z: 1.05 } },
    { action: 'sit', duration: 4 },
    { action: 'walk', duration: 4, to: { x: -1.25, z: -0.95 } },
    { action: 'sit', duration: 4 },
    { action: 'walk', duration: 5, to: { x: 1.35, z: -0.8 } },
    { action: 'sit', duration: 1.5 },
    { action: 'walk', duration: 5.5, to: HOME_SPOTS.treeBase },
    { action: 'sit', duration: 2, face: headingTowards(HOME_SPOTS.treeBase, HOME_SPOTS.perch) },
    { action: 'jump', duration: 0.6, to: HOME_SPOTS.perch, arc: 0.3 },
    { action: 'perch', duration: 11.4, face: headingTowards(HOME_SPOTS.perch, HOME_SPOTS.play) },
    { action: 'jump', duration: 0.6, to: { ...HOME_SPOTS.belowPerch, y: 0 }, arc: 0.15 },
    { action: 'walk', duration: 5.4, to: { x: 1.45, z: 0.75 } },
    { action: 'sit', duration: 11 }
  ]
);

/** Floor positions used by the office routine. */
export const OFFICE_SPOTS = {
  /** In front of the radar test bench against the left-hand wall. */
  lab: { x: -1.95, z: 1.0 },
  /** Beside the lunch stool, then on it, at the round table centred on (0.9, 1.35). */
  lunchStand: { x: 0.55, z: 0.6 },
  lunchSeat: { x: 0.9, z: 0.6 }
} as const;

export const OFFICE_HERO_TRACK = createTrack<HeroAction>(DESK_START, [
  { action: 'type', duration: 14 },
  { action: 'walk', duration: 3.4, to: OFFICE_SPOTS.lab },
  { action: 'idle', duration: 0.4, face: -Math.PI / 2 },
  { action: 'lab', duration: 10 },
  { action: 'walk', duration: 3.4, to: HERO_DESK_SPOT },
  { action: 'idle', duration: 0.4, face: Math.PI },
  { action: 'type', duration: 9 },
  { action: 'walk', duration: 2.6, to: OFFICE_SPOTS.lunchStand },
  { action: 'idle', duration: 0.4, face: 0 },
  { action: 'sit-down', duration: 1, to: OFFICE_SPOTS.lunchSeat, face: 0 },
  { action: 'eat', duration: 9 },
  { action: 'stand-up', duration: 1, to: OFFICE_SPOTS.lunchStand, face: 0 },
  { action: 'walk', duration: 2.6, to: HERO_DESK_SPOT },
  { action: 'idle', duration: 0.4, face: Math.PI },
  { action: 'type', duration: 2.4 }
]);

/** Phases of play: wave the wand at the cat on the tree, then crouch beside the other cat. */
export const PLAY_TIMING = { crouchAt: 6.5, crouchDuration: 0.8, riseAt: 11.2 } as const;

/** How far Lucian is crouched during play, from 0 (standing) to 1. */
export function getPlayCrouch(playTime: number): number {
  const { crouchAt, crouchDuration, riseAt } = PLAY_TIMING;
  if (playTime < crouchAt) return 0;
  if (playTime < crouchAt + crouchDuration) {
    return easeInOutSine((playTime - crouchAt) / crouchDuration);
  }
  if (playTime < riseAt) return 1;
  return 1 - easeInOutSine(clamp01((playTime - riseAt) / crouchDuration));
}

/** How far the hips drop while sitting down, seated, or standing up, from 0 to 1. */
export function getSeatAmount(pose: TrackPose<HeroAction>): number {
  switch (pose.action) {
    case 'sit-down':
      return easeInOutSine(pose.progress);
    case 'stand-up':
      return 1 - easeInOutSine(pose.progress);
    case 'type-seated':
    case 'eat':
      return 1;
    default:
      return 0;
  }
}

/* -------------------------------------------------------------------------------------------- */
/* Office lab                                                                                    */
/* -------------------------------------------------------------------------------------------- */

export type LabTask = 'power' | 'tune' | 'verify';

/** Supply voltage the radar unit under test runs from. */
export const LAB_SUPPLY_VOLTS = 28;

export interface LabFrame {
  /** What Lucian is doing at the bench, or null when he is elsewhere. */
  task: LabTask | null;
  /** Bench power supply output, in volts and amperes. */
  volts: number;
  amps: number;
  /** Whether the RF signal generator's output is on, injecting a simulated echo. */
  rf: boolean;
  /** Whether the radar reports the injected target on its display. */
  target: boolean;
  /** The radar unit's status: unpowered, running its self-test, or passed. */
  status: 'off' | 'testing' | 'pass';
}

export const LAB_TIMING = {
  /** Reach up and switch on the power supply. */
  powerOnAt: 1.6,
  rampDuration: 0.6,
  /** Set the frequency on the RF generator, then enable its output. */
  tuneAt: 3,
  rfOnAt: 4.8,
  /** Probe the unit and watch the radar display pick up the target. */
  verifyAt: 6.5,
  targetAt: 5.4,
  passAt: 8.6
} as const;

/**
 * Hardware-lab state `labTime` seconds into a visit, or switched off when `labTime` is null:
 * Lucian powers the radar from the bench supply, injects an echo from the RF generator, and
 * checks that the radar detects it before the self-test passes.
 */
export function getLabFrame(labTime: number | null): LabFrame {
  if (labTime === null) {
    return { task: null, volts: 0, amps: 0, rf: false, target: false, status: 'off' };
  }
  const timing = LAB_TIMING;
  const task: LabTask =
    labTime < timing.tuneAt ? 'power' : labTime < timing.verifyAt ? 'tune' : 'verify';
  const volts = LAB_SUPPLY_VOLTS * clamp01((labTime - timing.powerOnAt) / timing.rampDuration);
  const rf = labTime >= timing.rfOnAt;
  return {
    task,
    volts,
    amps: volts > 0 ? (volts / LAB_SUPPLY_VOLTS) * (rf ? 1.8 : 1.2) : 0,
    rf,
    target: labTime >= timing.targetAt,
    status: labTime >= timing.passAt ? 'pass' : volts > 0 ? 'testing' : 'off'
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Routine frames                                                                                */
/* -------------------------------------------------------------------------------------------- */

export interface HomeRoutineFrame {
  hero: TrackPose<HeroAction>;
  /** How far the standing desk is lowered, from 0 (standing height) to 1. */
  deskLift: number;
  chair: { x: number; z: number };
  sleepyCat: TrackPose<CatAction>;
  curiousCat: TrackPose<CatAction>;
}

export interface OfficeRoutineFrame {
  hero: TrackPose<HeroAction>;
  deskLift: number;
  lab: LabFrame;
}

function deskLiftFor(pose: TrackPose<HeroAction>): number {
  switch (pose.action) {
    case 'desk-down':
      return easeInOutSine(pose.progress);
    case 'desk-up':
      return 1 - easeInOutSine(pose.progress);
    case 'sit-down':
    case 'type-seated':
    case 'stand-up':
      return 1;
    default:
      return 0;
  }
}

export function getHomeRoutine(time: number): HomeRoutineFrame {
  const hero = getTrackPose(HOME_HERO_TRACK, time);
  const { chairParked, chairSeated } = HOME_SPOTS;
  // The chair rolls in under Lucian as he sits, and back out as he stands.
  const seat = getSeatAmount(hero);
  return {
    hero,
    deskLift: deskLiftFor(hero),
    chair: { x: chairParked.x, z: lerp(chairParked.z, chairSeated.z, seat) },
    sleepyCat: getTrackPose(HOME_SLEEPY_CAT_TRACK, time),
    curiousCat: getTrackPose(HOME_CURIOUS_CAT_TRACK, time)
  };
}

export function getOfficeRoutine(time: number): OfficeRoutineFrame {
  const hero = getTrackPose(OFFICE_HERO_TRACK, time);
  return {
    hero,
    deskLift: 0,
    lab: getLabFrame(hero.action === 'lab' ? hero.actionTime : null)
  };
}
