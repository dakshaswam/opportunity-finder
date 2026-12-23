import { Profile, Team } from '../types';

/** Fake UT students so matching has someone to match with. */
export type MockStudent = Profile & { interestedIn: string[] };

export const STUDENTS: MockStudent[] = [
  { id: 's1', name: 'Priya R.', email: 'priya@utexas.edu', status: 'international', year: 'junior', major: 'Finance', skills: ['modeler'], commitment: 'win', hoursPerWeek: 10, interestedIn: ['c1', 'c4', 'c8'] },
  { id: 's2', name: 'Marcus T.', email: 'marcus@utexas.edu', status: 'citizen', year: 'junior', major: 'Economics', skills: ['researcher'], commitment: 'win', hoursPerWeek: 8, interestedIn: ['c1', 'c3'] },
  { id: 's3', name: 'Sofia L.', email: 'sofia@utexas.edu', status: 'permanent_resident', year: 'sophomore', major: 'Business Honors', skills: ['presenter', 'designer'], commitment: 'win', hoursPerWeek: 10, interestedIn: ['c1', 'c2', 'c5'] },
  { id: 's4', name: 'Jae K.', email: 'jae@utexas.edu', status: 'international', year: 'freshman', major: 'Computer Science', skills: ['modeler', 'researcher'], commitment: 'experience', hoursPerWeek: 5, interestedIn: ['c2', 'c8'] },
  { id: 's5', name: 'Elena M.', email: 'elena@utexas.edu', status: 'citizen', year: 'senior', major: 'Accounting', skills: ['researcher', 'presenter'], commitment: 'win', hoursPerWeek: 12, interestedIn: ['c4', 'c7'] },
  { id: 's6', name: 'Omar A.', email: 'omar@utexas.edu', status: 'international', year: 'sophomore', major: 'MIS', skills: ['designer'], commitment: 'experience', hoursPerWeek: 4, interestedIn: ['c1', 'c5', 'c6'] },
  { id: 's7', name: 'Hannah W.', email: 'hannah@utexas.edu', status: 'citizen', year: 'junior', major: 'Mathematics', skills: ['modeler'], commitment: 'win', hoursPerWeek: 15, interestedIn: ['c8', 'c4', 'c6'] },
  { id: 's8', name: 'Diego F.', email: 'diego@utexas.edu', status: 'permanent_resident', year: 'senior', major: 'Plan II', skills: ['presenter'], commitment: 'experience', hoursPerWeek: 6, interestedIn: ['c5', 'c2'] },
];

export const SEED_TEAMS: Team[] = [
  { id: 't1', competitionId: 'c1', memberIds: ['s1', 's2'], lookingFor: ['presenter', 'designer'] },
  { id: 't2', competitionId: 'c4', memberIds: ['s5'], lookingFor: ['modeler'] },
];
