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
    assert.ok(web.includes('- Sì: 2 voti (66.67% sul totale, 66.67% senza astensioni)'));
    assert.ok(web.includes('- No: 1 voto (33.33% sul totale, 33.33% senza astensioni)'));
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
    assert.ok(web.includes('Candidato: Alice, Voti: 3.00 (60.00% sul totale, 60.00% senza astensioni)'));
    assert.ok(web.includes('Candidato: Bob, Voti: 1.67 (55.56% sul totale, 55.56% senza astensioni)'));
    assert.ok(web.includes('Candidato: Carol, Voti: 1.33 (44.44% sul totale, 44.44% senza astensioni)'));
    assert.ok(web.includes('Candidato: Bob, Voti: 1.67 (100.00% sul totale, 100.00% senza astensioni)'));
});

test('web percentages exclude Astensione and Mi astengo from their second denominator', () => {
    const votes = ['Sì', 'No', 'Astensione', 'Mi astengo'].map((answer) => {
        const vote = new Vote('', '');
        vote.addQuestionAnswer('Approvare?', answer);
        return vote;
    });
    const web = [];

    processVotes(votes, {
        verbalize: (message, verbose, result) => {
            web.push(formatWebVerbalization(message, result));
        },
    });

    assert.ok(web.includes('- Sì: 1 voto (25.00% sul totale, 50.00% senza astensioni)'));
    assert.ok(web.includes('- No: 1 voto (25.00% sul totale, 50.00% senza astensioni)'));
    assert.ok(web.includes('- Astensione: 1 voto (25.00% sul totale, 0.00% senza astensioni)'));
    assert.ok(web.includes('- Mi astengo: 1 voto (25.00% sul totale, 0.00% senza astensioni)'));
});

test('web percentages handle a vote made entirely of abstentions', () => {
    const votes = ['Astensione', 'Mi astengo'].map((answer) => {
        const vote = new Vote('', '');
        vote.addQuestionAnswer('Approvare?', answer);
        return vote;
    });
    const web = [];

    processVotes(votes, {
        verbalize: (message, verbose, result) => {
            web.push(formatWebVerbalization(message, result));
        },
    });

    assert.ok(web.includes('- Astensione: 1 voto (50.00% sul totale, 0.00% senza astensioni)'));
    assert.ok(web.includes('- Mi astengo: 1 voto (50.00% sul totale, 0.00% senza astensioni)'));
});

test('web STV percentages exclude abstention candidates from the second denominator', () => {
    const votes = [
        ['Alice', 'Mi astengo'],
        ['Alice'],
        ['Astensione'],
    ].map((ranking) => {
        const vote = new Vote('', '');
        vote.addQuestionAnswer('Elezione', STVote.fromPreferences(ranking));
        return vote;
    });
    const web = [];

    processVotes(votes, {
        seatsByQuestion: { Elezione: 1 },
        verbalize: (message, verbose, result) => {
            web.push(formatWebVerbalization(message, result));
        },
    });

    assert.ok(web.includes('Candidato: Alice, Voti: 2.00 (66.67% sul totale, 100.00% senza astensioni)'));
    assert.ok(web.includes('Candidato: Astensione, Voti: 1.00 (33.33% sul totale, 0.00% senza astensioni)'));
});
