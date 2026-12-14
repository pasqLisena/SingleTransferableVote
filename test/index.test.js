import test from 'node:test';
import assert from 'node:assert/strict';
import { importVotes, selectValidVotes, processVotes } from '../src/index.js';
import STVote from '../src/STVote.js';
import Vote from '../src/Vote.js';
import { processVotes as processVotesShared } from '../src/processing.js';
import { proposeConfig, parseVotes } from '../src/webAppHelpers.js';

const TOKEN_FILE = 'data/Milano/MilanoToken.csv';
const VOTE_FILE = 'data/Milano/Elezioni City Lead Milano (Responses).xlsx';

// test('importVotes parses CSV vote files into Vote objects', () => {
//   const result = importVotes('data/Lazio/Elezioni Regional Lead Lazio (Responses) - Form Responses 1.csv');

//   assert.equal(result.length, 23);
//   assert.ok(result[0].token);
// });

// test('importVotes parses XLSX vote files into row objects', () => {
//   const result = importVotes('data/Roma/Elezioni City Lead Roma (Responses).xlsx');

//   assert.ok(result.length > 0);
// });

// test('importVotes rejects unsupported file formats', () => {
//   assert.throws(() => importVotes('data/Lazio/LazioToken.txt'), /Unsupported file format/);
// });

// test('selectValidVotes returns votes with tokens present in the token file', () => {
//   const result = selectValidVotes(
//     'data/Lazio/Elezioni Regional Lead Lazio (Responses) - Form Responses 1.csv',
//     'data/Lazio/LazioToken.csv'
//   );

//   assert.equal(result.length, 23);
// });

// test('process votes to return the verdict', () => {
//     const votes = selectValidVotes(VOTE_FILE, TOKEN_FILE);

//     const result = processVotes(votes);
//     assert.equal(result.length, 16);
// });

// test('importVotes normalizes FPTP and STV questions in Vote objects', () => {
//         const votes = importVotes('data/CD2021/Voti Elezione Direttivo 29 Novembre 2021 PUBBLICO - Form Responses 1.csv');
//         const firstVote = votes[0];

//         assert.equal(
//             firstVote.questions['Candidato alla Tesoreria | Paolo Manetta'],
//             'Favorevole'
//         );
//         assert.deepEqual(
//             firstVote.questions['Candidati alla Presidenza | Genere maschile - Ordina i candidati in base alla tua preferenza: la 1a scelta come preferita e la 2a scelta come ultima.'],
//             ['Stefan De Jonghe', 'Gianluca Guerra']
//         );
//         assert.deepEqual(
//             firstVote.questions['Candidate alla Presidenza | Genere femminile - Ordina le candidate in base alla tua preferenza: la 1a scelta come preferita e la 3a scelta come ultima.'],
//             ['Giulia Romana Mele', 'Eliana Canavesio', 'Giulia Pretini']
//         );
// });

test('processVotes processes STV questions', () => {
        const votes = selectValidVotes('data/CD2021/Voti Elezione Direttivo 29 Novembre 2021 PUBBLICO - Form Responses 1.csv');

        let vt = processVotes(votes);

        assert.equal(vt.length, 341);
});

test('importVotes parses all ranked choices from the Roma 2027 file', () => {
        const votes = importVotes(
                'data/Consultazione_ Elezioni Amministrative Roma 2027 (Responses) - Form Responses 1.csv'
        );
        const stvAnswer = Object.values(votes[0].questions).find(
                (answer) => typeof answer?.getCandidates === 'function'
        );

        assert.equal(stvAnswer.getCandidates().length, 7);
        assert.equal(stvAnswer.getCandidates()[5], 'Casa Riformista');
        assert.equal(stvAnswer.getCandidates()[6], 'Demos');
});

test('parseVotes skips questions marked as disabled', () => {
        const rows = [
                {
                        timestamp: '2026-01-01 10:00:00',
                        Token: 'token-1',
                        'Domanda FPTP': 'Alice',
                        'Domanda STV [Bob]': '1',
                        'Domanda STV [Carol]': '2',
                },
        ];

        const config = proposeConfig(rows);
        config.questions.find((question) => question.text === 'Domanda FPTP').type = 'DISABLED';

        const votes = parseVotes(rows, config);

        assert.equal(votes.length, 1);
        assert.deepEqual(Object.keys(votes[0].questions), ['Domanda STV']);
});

test('full ranking silently simulates every seat count', () => {
        const question = 'Scegli i candidati';
        const preferences = [
                ['Alice', 'Bob', 'Carol'],
                ['Alice', 'Carol', 'Bob'],
                ['Alice', 'Bob', 'Carol'],
                ['Bob', 'Alice', 'Carol'],
                ['Carol', 'Bob', 'Alice'],
        ];
        const votes = preferences.map((ranking, index) => {
                const vote = new Vote(`token-${index}`, `2026-01-0${index + 1}`);
                vote.addQuestionAnswer(question, STVote.fromPreferences(ranking));
                return vote;
        });
        const messages = [];

        processVotesShared(votes, {
                seatsByQuestion: { [question]: 2 },
                fullRankingByQuestion: { [question]: true },
                verbalize: (message) => messages.push(message),
        });

        const rankingStart = messages.indexOf('Classifica completa STV:');
        const ranking = messages.slice(rankingStart + 1);

        assert.ok(rankingStart > -1);
        assert.deepEqual(ranking, ['1. Alice', '2. Bob', '3. Carol']);
        assert.equal(messages.filter((message) => message.startsWith('Posti da assegnare')).length, 1);
});

