// Route table: same paths as the old Next.js app/api folders. Each handler file mirrors one old route.ts.
import { Router } from 'express';
import * as aiAnalyzeCode from './ai.analyze-code';
import * as analyticsLeetcodeActivity from './analytics.leetcode-activity';
import * as authGithub from './auth.github';
import * as authGithubCallback from './auth.github.callback';
import * as githubStatus from './github.status';
import * as githubDisconnect from './github.disconnect';
import * as authLogin from './auth.login';
import * as authLogout from './auth.logout';
import * as authRefresh from './auth.refresh';
import * as authRegister from './auth.register';
import * as dashboard from './dashboard';
import * as githubPush from './github-push';
import * as githubFolders from './github.folders';
import * as githubSetupRepo from './github.setup-repo';
import * as graph from './graph';
import * as mistakes from './mistakes';
import * as patterns from './patterns';
import * as patternProblems from './patterns.id.problems';
import * as problems from './problems';
import * as problemsMultiApproach from './problems.multi-approach';
import * as problem from './problems.id';
import * as problemDrawing from './problems.id.drawing';
import * as problemSolutions from './problems.id.solutions';
import * as problemSolution from './problems.id.solutions.solutionId';
import * as problemSolutionVisibility from './problems.id.solutions.solutionId.visibility';
import * as problemSolutionPatterns from './problems.id.solutions.solutionId.patterns';
import * as friends from './friends';
import * as oaFriends from './oa.friends';
import * as extension from './extension';
import * as activity from './activity';
import * as problemReviewSchedule from './problems.id.review-schedule';
import * as problemReview from './problems.id.review';
import * as reviewQueue from './review.queue';
import * as settingsLeetcodeUsername from './settings.leetcode-username';
import * as shared from './shared.token';
import * as submissionAttempts from './submission-attempts';

const r = Router();

r.post('/ai/analyze-code', aiAnalyzeCode.POST);
r.get('/analytics/leetcode-activity', analyticsLeetcodeActivity.GET);

r.get('/auth/github', authGithub.GET);
r.get('/auth/github/callback', authGithubCallback.GET);
r.get('/github/status', githubStatus.GET);
r.post('/github/disconnect', githubDisconnect.POST);
r.post('/auth/login', authLogin.POST);
r.post('/auth/logout', authLogout.POST);
r.post('/auth/refresh', authRefresh.POST);
r.post('/auth/register', authRegister.POST);

r.get('/dashboard', dashboard.GET);

r.post('/github-push', githubPush.POST);
r.get('/github/folders', githubFolders.GET);
r.post('/github/setup-repo', githubSetupRepo.POST);

r.get('/graph', graph.GET);
r.get('/mistakes', mistakes.GET);

r.get('/patterns', patterns.GET);
r.get('/patterns/:id/problems', patternProblems.GET);

r.get('/problems', problems.GET);
r.post('/problems', problems.POST);
r.get('/problems/multi-approach', problemsMultiApproach.GET); // before /problems/:id
r.get('/problems/by-slug/:slug', extension.BY_SLUG);
r.get('/problems/:id', problem.GET);
r.put('/problems/:id', problem.PUT);
r.delete('/problems/:id', problem.DELETE);
r.get('/problems/:id/drawing', problemDrawing.GET);
r.put('/problems/:id/drawing', problemDrawing.PUT);
r.post('/problems/:id/solutions', problemSolutions.POST);
r.patch('/problems/:id/solutions/:solutionId', problemSolution.PATCH);
r.put('/problems/:id/solutions/:solutionId', problemSolution.PUT);
r.delete('/problems/:id/solutions/:solutionId', problemSolution.DELETE);
r.patch('/problems/:id/solutions/:solutionId/visibility', problemSolutionVisibility.PATCH);
r.put('/problems/:id/solutions/:solutionId/patterns', problemSolutionPatterns.PUT);
r.get('/problems/:id/friends', friends.FOR_PROBLEM);

r.get('/friends', friends.LIST);
r.get('/friends/activity', activity.GET); // before /friends/:id routes
r.post('/friends/invite/reset', friends.RESET_INVITE); // before /friends/invite/:token
r.get('/friends/invite/:token', friends.VIEW_INVITE);
r.post('/friends/invite/:token/accept', friends.ACCEPT_INVITE);
r.delete('/friends/:id', friends.REMOVE);
r.get('/friends/:id/solutions', friends.FRIEND_SOLUTIONS);
r.get('/oa/friends', oaFriends.GET);
r.patch('/problems/:id/review-schedule', problemReviewSchedule.PATCH);
r.post('/problems/:id/review', problemReview.POST);

r.get('/review/queue', reviewQueue.GET);
r.get('/review/due-count', extension.DUE_COUNT);
r.get('/settings/leetcode-username', settingsLeetcodeUsername.GET);
r.patch('/settings/leetcode-username', settingsLeetcodeUsername.PATCH);
r.patch('/settings/social', activity.PATCH_SOCIAL);
r.get('/shared/:token', shared.GET);
r.post('/submission-attempts', submissionAttempts.POST);
r.get('/submission-attempts', submissionAttempts.GET);

export default r;
