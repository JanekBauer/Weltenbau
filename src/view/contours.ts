/** Höhenlinien der Ansicht „Höhen“: je näher, desto enger. 0 heißt keine, denn von weitem lägen sie übereinander. */
const STEPS: [number, number][] = [[0.12, 25], [0.35, 50], [0.8, 100], [2, 200], [4.5, 500]];
/** Abstand der Linien in m bei so vielen km je Bildpunkt */
export const contourStep = (kmPerPx: number) => STEPS.find(([km]) => kmPerPx <= km)?.[1] ?? 0;
