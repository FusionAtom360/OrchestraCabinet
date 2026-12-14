export { describeAuthError } from './authErrors';
export { signInWithGoogle, signOutUser, subscribeSession } from './auth';
export { isConfigured } from './firebase';
export type { SessionState } from './session';
export { isSourceOfTruth, writeWithHistory } from './history';
export {
  HISTORY_PAGE_SIZE,
  listHistory,
  revertEntry,
  type HistoryCursor,
  type HistoryFilter,
  type HistoryPage,
  type HistoryRow,
} from './historyLog';
export { addUser, changeRole, listUsers, removeUser, USER_LIMIT } from './users';
export { loadTemplateFile } from './templateFiles';
export {
  listPeople,
  PEOPLE_LIMIT,
  savePeopleImport,
  savePerson,
  type ImportOutcome,
} from './people';
export {
  listParts,
  listPieces,
  PART_LIMIT,
  PIECE_LIMIT,
  savePart,
  savePiece,
  type PartRow,
  type PieceRow,
} from './library';
export {
  CONCERT_OPTION_LIMIT,
  deleteEvent,
  EVENT_READ_LIMIT,
  listConcertEvents,
  listConcertOptions,
  listEventsInRange,
  saveEvent,
  type ConcertOption,
} from './events';
export { CONCERT_LIMIT, getNextConcertFrom, listConcerts, saveConcert } from './concerts';
export { getPinnedLinks, savePinnedLinks } from './settings';
export { loadHome, loadHomeFrom, type HomeData } from './home';
export { CHAIR_LIMIT, copySeatingBetween, listChairs, saveChair } from './seating';
export { ASSIGNMENT_LIMIT, listAssignments, removeAssignment, saveAssignment } from './assignments';
export { deletePart, deletePerson, deletePiece, type DeleteResult } from './safeDelete';
