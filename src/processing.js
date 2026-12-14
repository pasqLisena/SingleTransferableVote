import STVote from './STVote.js';
import { timestampToDate } from './utils.js';

const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{43}$/;
const ABSTENTION_LABELS = new Set(['astensione', 'mi astengo']);

function isAbstentionLabel(label) {
    return ABSTENTION_LABELS.has(String(label).trim().toLowerCase());
}

function selectValidVotesFromVotes(votes, options = {}) {
    const {
        tokenSet = null,
        verbalize = () => {},
        receivedVotesVerbose = true,
    } = options;

    const sortedVotes = [...votes].sort((a, b) => a.timestamp - b.timestamp);

    verbalize(
        `Primo voto ricevuto il: ${sortedVotes[0] ? timestampToDate(sortedVotes[0].timestamp).toISOString() : 'timestamp non disponibile'}`, true
    );
    verbalize(`Ultimo voto ricevuto il: ${sortedVotes[sortedVotes.length - 1] ? timestampToDate(sortedVotes[sortedVotes.length - 1].timestamp).toISOString()
        : 'timestamp non disponibile'}`, true);


    if (tokenSet) {
        verbalize(`Aventi diritto al voto (token generati): ${tokenSet.size}`);
    } else {
        verbalize('Nessun file token specificato. I token validi sono tutti quelli che rispettano il formato');
    }

    verbalize(`Voti ricevuti: ${sortedVotes.length}`, receivedVotesVerbose);

    let validVotes;
    let invalidVotes;

    if (tokenSet) {
        validVotes = sortedVotes.filter((vote) => tokenSet.has(vote.token));
        invalidVotes = sortedVotes.filter((vote) => !tokenSet.has(vote.token));
        verbalize(`Voti validi (corrispondenza con token): ${validVotes.length}`);
    } else {
        validVotes = sortedVotes.filter((vote) => TOKEN_FORMAT_REGEX.test(vote.token));
        invalidVotes = sortedVotes.filter((vote) => !TOKEN_FORMAT_REGEX.test(vote.token));
        verbalize(`Voti validi (rispettano il formato token): ${validVotes.length}`);
    }

    if (invalidVotes.length > 0) {
        verbalize(`Token non corrispondenti: ${invalidVotes.map((vote) => vote.token).join(', ')}`, true);
    }

    const uniqueVotesByToken = new Map();
    const duplicateTokens = [];

    for (const vote of validVotes) {
        if (uniqueVotesByToken.has(vote.token)) {
            duplicateTokens.push(vote.token);
        }

        uniqueVotesByToken.set(vote.token, vote);
    }

    const uniqueVotes = Array.from(uniqueVotesByToken.values());
    verbalize(`Voti validi univoci (solo l'ultimo voto espresso verrà considerato): ${uniqueVotes.length}`);

    if (duplicateTokens.length > 0) {
        verbalize(`Token duplicati (voti multipli per token): ${duplicateTokens.join(', ')}`, true);
    }

    return uniqueVotes;
}

function countVotesFPTP(votes, question, verbalize) {
    const voteCounts = {};

    for (const vote of votes) {
        const answer = vote.questions[question];
        if (typeof answer === 'string' && answer) {
            voteCounts[answer] = (voteCounts[answer] || 0) + 1;
        }
    }

    verbalize(`Conteggio dei voti per la domanda "${question}":`);
    const total = Object.values(voteCounts).reduce((sum, count) => sum + count, 0);
    const nonAbstentionTotal = Object.entries(voteCounts)
        .filter(([answer]) => !isAbstentionLabel(answer))
        .reduce((sum, [, count]) => sum + count, 0);
    for (const [answer, count] of Object.entries(voteCounts)) {
        verbalize(
            `- ${answer}: ${count} vot${count === 1 ? 'o' : 'i'}`,
            false,
            { count, total, nonAbstentionTotal, isAbstention: isAbstentionLabel(answer) }
        );
    }
}

function getCandidates(votes, question) {
    const candidates = [];
    const seen = new Set();

    for (const vote of votes) {
        const preference = vote.questions[question];
        if (!(preference instanceof STVote)) {
            continue;
        }

        for (const candidate of preference.getCandidates()) {
            if (!seen.has(candidate)) {
                seen.add(candidate);
                candidates.push(candidate);
            }
        }
    }

    return candidates;
}

function getFreshPreferences(votes, question) {
    return votes
        .filter((vote) => vote.questions[question] instanceof STVote)
        .map((vote) => STVote.fromPreferences(vote.questions[question].getCandidates()));
}

function processVotesSTV(
    votes,
    question,
    numSeats,
    verbalize,
    chooseTiedCandidate = (candidateNames) =>
        candidateNames[Math.floor(Math.random() * candidateNames.length)]
) {
    verbalize(`Posti da assegnare : ${numSeats}`);

    const totalVotes = votes.length;
    const quota = totalVotes / (numSeats + 1);
    verbalize(`Quota da raggiungere : ${quota}`);

    const initialCandidates = getCandidates(votes, question);
    const candidates = {};
    initialCandidates.forEach((candidate) => {
        candidates[candidate] = [];
    });

    verbalize(`Candidati iniziali : ${Object.keys(candidates).join(', ')}`);

    let electedCandidates = [];
    const preferences = getFreshPreferences(votes, question);

    for (let round = 1; round <= 100; round += 1) {
        verbalize(`\n--- Round ${round} ---`);

        Object.keys(candidates).forEach((candidate) => {
            candidates[candidate] = [];
        });

        const roundCounts = {};
        for (const candidate of Object.keys(candidates)) {
            roundCounts[candidate] = 0;
        }

        for (const preference of preferences) {
            const [, choice] = preference.get();
            if (!choice || !Object.prototype.hasOwnProperty.call(candidates, choice)) {
                continue;
            }
            candidates[choice].push(preference);
        }

        for (const [candidate, candidatePreferences] of Object.entries(candidates)) {
            const totalWeight = candidatePreferences.reduce((sum, pref) => sum + pref.weight, 0);
            roundCounts[candidate] = totalWeight;
        }

        const roundTotal = Object.values(roundCounts).reduce((sum, count) => sum + count, 0);
        const nonAbstentionTotal = Object.entries(roundCounts)
            .filter(([candidate]) => !isAbstentionLabel(candidate))
            .reduce((sum, [, count]) => sum + count, 0);
        for (const [candidate, count] of Object.entries(roundCounts)) {
            verbalize(
                `Candidato: ${candidate}, Voti: ${(Math.round(count * 100) / 100).toFixed(2)}`,
                false,
                {
                    count,
                    total: roundTotal,
                    nonAbstentionTotal,
                    isAbstention: isAbstentionLabel(candidate),
                }
            );
        }

        const seatsLeft = numSeats - electedCandidates.length;
        const remainingCandidates = Object.keys(candidates);
        const shouldElectRemaining = remainingCandidates.length <= seatsLeft;
        const currentElectedCandidates = (shouldElectRemaining
            ? Object.entries(roundCounts)
            : Object.entries(roundCounts).filter(([, count]) => count >= quota))
            .sort(([leftCandidate, leftCount], [rightCandidate, rightCount]) =>
                rightCount - leftCount || initialCandidates.indexOf(leftCandidate) - initialCandidates.indexOf(rightCandidate)
            )
            .map(([candidate]) => candidate)
            .slice(0, seatsLeft);

        electedCandidates = electedCandidates.concat(currentElectedCandidates);

        if (currentElectedCandidates.length > 0) {
            verbalize('Candidati eletti in questo round:');

            for (const elected of currentElectedCandidates) {
                const overflow = roundCounts[elected] - quota;
                verbalize(`- ${elected} con ${roundCounts[elected]} voti (+${(Math.round(overflow * 100) / 100).toFixed(2)} sulla quota)`);

                candidates[elected].forEach((preference) => {
                    const transferFactor = roundCounts[elected] > 0
                        ? overflow / roundCounts[elected]
                        : 0;
                    preference.redistribute(transferFactor, electedCandidates);
                });

                verbalize(
                    `Ridstribuiti ${candidates[elected].length} voti di ${elected} con peso totale ${candidates[elected].reduce((sum, pref) => sum + pref.weight, 0)}`,
                    true
                );

                delete candidates[elected];
            }
        } else {
            verbalize('Nessun candidato ha raggiunto la quota in questo round.');

            const minVotes = Math.min(...Object.values(roundCounts));
            const candidatesWithMinVotes = Object.entries(roundCounts)
                .filter(([, count]) => count === minVotes)
                .map(([candidate]) => candidate);

            const eliminatedCandidate = chooseTiedCandidate(candidatesWithMinVotes);
            verbalize(`Candidato eliminato: ${eliminatedCandidate} con ${roundCounts[eliminatedCandidate]} voti`);

            candidates[eliminatedCandidate].forEach((preference) => {
                preference.redistribute(1, electedCandidates);
            });

            delete candidates[eliminatedCandidate];
        }

        if (electedCandidates.length >= numSeats) {
            verbalize(`Tutti i posti sono stati assegnati. Candidati eletti: ${electedCandidates.join(', ')}`);
            break;
        }
    }

    return electedCandidates;
}

function processFullRanking(votes, question, verbalize) {
    const candidates = getCandidates(votes, question);
    const ranking = [];
    const rankedCandidates = new Set();

    for (let seats = 1; seats <= candidates.length; seats += 1) {
        const electedCandidates = processVotesSTV(
            votes,
            question,
            seats,
            () => {},
            (tiedCandidates) => tiedCandidates[0]
        );

        for (const candidate of electedCandidates) {
            if (!rankedCandidates.has(candidate)) {
                rankedCandidates.add(candidate);
                ranking.push(candidate);
            }
        }
    }

    for (const candidate of candidates) {
        if (!rankedCandidates.has(candidate)) {
            ranking.push(candidate);
        }
    }

    verbalize('Classifica completa STV:');
    ranking.forEach((candidate, index) => {
        verbalize(`${index + 1}. ${candidate}`);
    });
}

function processVotes(votes, options = {}) {
    if (!votes.length) {
        return [];
    }

    const {
        seatsByQuestion = {},
        fullRankingByQuestion = {},
        verbalize = () => {},
        guessSeatCount = (question) => (question.toLowerCase().includes('consiglier') ? 3 : 1),
    } = options;

    const questions = Object.keys(votes[0].questions);

    for (const question of questions) {
        if (votes[0].questions[question] instanceof STVote) {
            verbalize(`\n\n** Elaborazione del voto per la domanda STV: ${question} **`);
            const numSeats = seatsByQuestion[question] || guessSeatCount(question);
            processVotesSTV(votes, question, numSeats, verbalize);
            if (fullRankingByQuestion[question]) {
                processFullRanking(votes, question, verbalize);
            }
        } else {
            verbalize(`\n\n** Elaborazione del voto per la domanda a maggioranza: ${question} **`);
            countVotesFPTP(votes, question, verbalize);
        }
    }

    return votes;
}

export {
    selectValidVotesFromVotes,
    processVotes,
};
