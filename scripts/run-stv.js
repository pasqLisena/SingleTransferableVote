import path from 'node:path';
import { fileURLToPath } from 'node:url';
import STVote from '../src/STVote.js';
import {
    processVotes,
    selectValidVotes,
} from '../src/index.js';

const DEFAULT_VOTES_FILE = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'data',
    'Consultazione_ Elezioni Amministrative Roma 2027 (Responses) - Form Responses 1.csv'
);

const argumentsList = process.argv.slice(2);
const fullRanking = argumentsList.includes('--full-ranking');
const [seatsArgument, votesFileArgument = DEFAULT_VOTES_FILE, tokensFileArgument] =
    argumentsList.filter((argument) => argument !== '--full-ranking');
const seats = Number.parseInt(seatsArgument, 10);

if (!seatsArgument || String(seats) !== seatsArgument || seats < 1) {
    console.error('Usage: npm run stv -- <seats> [votes.csv] [tokens.csv] [--full-ranking]');
    process.exitCode = 1;
} else {
    const votes = selectValidVotes(
        path.resolve(votesFileArgument),
        tokensFileArgument ? path.resolve(tokensFileArgument) : null
    );

    if (!votes.length) {
        throw new Error('No valid votes were found.');
    }

    const stvQuestions = Object.keys(votes[0].questions).filter(
        (question) => votes[0].questions[question] instanceof STVote
    );

    if (!stvQuestions.length) {
        throw new Error('The selected file does not contain an STV question.');
    }

    const seatsByQuestion = Object.fromEntries(
        stvQuestions.map((question) => [question, seats])
    );
    const fullRankingByQuestion = Object.fromEntries(
        stvQuestions.map((question) => [question, fullRanking])
    );

    processVotes(votes, seatsByQuestion, fullRankingByQuestion);
}
