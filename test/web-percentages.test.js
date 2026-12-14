import test from 'node:test';
import assert from 'node:assert/strict';
import Vote from '../src/Vote.js';
import STVote from '../src/STVote.js';
import { processVotes } from '../src/processing.js';
import { formatWebVerbalization } from '../src/webAppHelpers.js';

test('web FPTP percentages use nonblank answers without changing plain messages', () => {
    const votes = ['Sì', 'Sì', 'No', ''].map((answer) => {
        const vote = new Vote('', '');
        vote.addQuestionAnswer('Approvare?', answer);
        return vote;
    });
    const plain = [];
    const web = [];

    processVotes(votes, {
        verbalize: (message, verbose, result) => {
            plain.push(message);
            web.push(formatWebVerbalization(message, result));
        },
    });

    assert.ok(plain.includes('- Sì: 2 voti'));
    assert.ok(plain.includes('- No: 1 voto'));
    assert.ok(web.includes('- Sì: 2 voti (66.67%)'));
    assert.ok(web.includes('- No: 1 voto (33.33%)'));
    assert.equal(formatWebVerbalization('unchanged'), 'unchanged');
    assert.equal(formatWebVerbalization('zero', { count: 0, total: 0 }), 'zero (0.00%)');
});

test('web STV percentages use unrounded active vote weights in every round', () => {
    const votes = [
        ['Alice', 'Bob'],
        ['Alice', 'Bob'],
        ['Alice', 'Carol'],
        ['Bob'],
        ['Carol'],
        [],
    ].map((ranking) => {
        const vote = new Vote('', '');
        vote.addQuestionAnswer('Elezione', STVote.fromPreferences(ranking));
        return vote;
    });
    const plain = [];
    const web = [];

    processVotes(votes, {
        seatsByQuestion: { Elezione: 2 },
        verbalize: (message, verbose, result) => {
            plain.push(message);
            web.push(formatWebVerbalization(message, result));
        },
    });

    assert.ok(plain.includes('Candidato: Alice, Voti: 3.00'));
    assert.ok(web.includes('Candidato: Alice, Voti: 3.00 (60.00%)'));
    assert.ok(web.includes('Candidato: Bob, Voti: 1.67 (55.56%)'));
    assert.ok(web.includes('Candidato: Carol, Voti: 1.33 (44.44%)'));
    assert.ok(web.includes('Candidato: Bob, Voti: 1.67 (100.00%)'));
});
