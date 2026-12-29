import { Activity, Team, User, Workout } from '../models/index.js';
import { Types } from 'mongoose';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function objectId(value: unknown, field: string) {
  if (typeof value !== 'string' || !Types.ObjectId.isValid(value)) {
    throw httpError(400, `${field} must be a well-formed ObjectId`);
  }
  return new Types.ObjectId(value);
}

function record(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'Request body must be an object');
  }
  return input as Record<string, unknown>;
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  const body = record(input);
  const userId = objectId(body.userId, 'userId');
  const teamId = objectId(body.teamId, 'teamId');
  if (typeof body.type !== 'string' || !body.type.trim()) throw httpError(400, 'type is required');
  if (typeof body.minutes !== 'number' || !Number.isFinite(body.minutes) || body.minutes <= 0) {
    throw httpError(400, 'minutes must be a positive number');
  }
  const [user, team] = await Promise.all([User.exists({ _id: userId }), Team.exists({ _id: teamId })]);
  if (!user) throw httpError(404, 'User not found');
  if (!team) throw httpError(404, 'Team not found');
  const activity = await Activity.create({
    user: userId,
    team: teamId,
    type: body.type.trim(),
    minutes: body.minutes,
    points: body.minutes,
    occurredAt: new Date(),
  });
  return activity.toJSON();
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  const body = record(input);
  if (typeof body.name !== 'string' || !body.name.trim()) throw httpError(400, 'name is required');
  if (typeof body.mascot !== 'string' || !body.mascot.trim()) throw httpError(400, 'mascot is required');
  const members = body.members === undefined ? [] : body.members;
  if (!Array.isArray(members)) throw httpError(400, 'members must be an array');
  const memberIds = members.map((member) => objectId(member, 'member'));
  if (memberIds.length) {
    const count = await User.countDocuments({ _id: { $in: memberIds } });
    if (count !== memberIds.length) throw httpError(404, 'One or more team members were not found');
  }
  const team = await Team.create({ name: body.name.trim(), mascot: body.mascot.trim(), members: memberIds });
  return team.toJSON();
}

export async function getLeaderboard() {
  const teams = await Team.find().lean();
  const activities = await Activity.find().select('team points').lean();
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const key = activity.team.toString();
    totals.set(key, (totals.get(key) ?? 0) + activity.points);
  }
  return teams
    .map((team) => ({ teamName: team.name, totalPoints: totals.get(team._id.toString()) ?? 0 }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) throw httpError(404, 'User not found');
  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const activityFocus = recentActivity?.type === 'run' || recentActivity?.type === 'cycle'
    ? 'endurance'
    : recentActivity?.type === 'strength'
      ? 'strength'
      : recentActivity?.type;
  const desiredFocus = activityFocus ?? user.fitnessGoal;
  const workouts = await Workout.find().lean();
  const suggestion = workouts.find((workout) => workout.focus === desiredFocus)
    ?? workouts.find((workout) => workout.focus === user.fitnessGoal)
    ?? workouts[0];
  if (!suggestion) return [];
  const reason = recentActivity
    ? `Matches your recent ${recentActivity.type} activity and ${desiredFocus} focus.`
    : `Matches your ${user.fitnessGoal} fitness goal.`;
  return [{ ...suggestion, reason }];
}

export { User };
