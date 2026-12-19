// Motor do Modo Demo e da camada de serviços no browser. É carregado à parte (import dinâmico), só quando
// faz falta: a landing page e a página de entrada abrem sem ele.
export { demo } from './demo';
export { ApiError, cardPaid, cardPrepare, mbwayOwn, mbwayPaid, mbwayPrepare, mbwayRecord, portal, READ_OPS, runOp } from '@shared/services';
