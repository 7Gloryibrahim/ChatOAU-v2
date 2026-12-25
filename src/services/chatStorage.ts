import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, stripUndefinedDeep } from '../firebase';
import { isValidBirthday } from '../utils/greetings';
import type { ChatAttachment, ChatMessage, ChatSession, UserProfile } from '../types';

function toIsoString(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function toMillis(val: unknown): number {
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      email: String(data.email ?? ''),
      firstName: String(data.firstName ?? ''),
      lastName: String(data.lastName ?? ''),
      nickname: typeof data.nickname === 'string' && data.nickname.trim() ? data.nickname.trim() : undefined,
      username: String(data.username ?? ''),
      preferredCallName: String(data.preferredCallName ?? data.nickname ?? data.firstName ?? ''),
      birthday: isValidBirthday(typeof data.birthday === 'string' ? data.birthday : undefined)
        ? data.birthday
        : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserBirthday(
  uid: string,
  birthday: string | null,
): Promise<string | undefined> {
  const path = `users/${uid}`;
  const clean = birthday && isValidBirthday(birthday) ? birthday : null;
  try {
    await updateDoc(doc(db, 'users', uid), {
      birthday: clean ?? deleteField(),
      updatedAt: serverTimestamp(),
    });
    return clean ?? undefined;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserChats(
  uid: string,
  onChats: (chats: ChatSession[]) => void,
): () => void {
  const path = `users/${uid}/chats`;
  const q = query(
    collection(db, 'users', uid, 'chats'),
    where('ownerId', '==', uid),
    limit(40),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatSession[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          title: String(data.title ?? 'New Chat'),
          messages: [],
          messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
          messagesLoaded: false,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
          archived: Boolean(data.archived),
        };
      });
      items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      onChats(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function fetchChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      limit(80),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      const msg: ChatMessage = {
        id: String(data.id ?? d.id),
        role: data.role === 'model' ? 'model' : 'user',
        text: String(data.text ?? ''),
        timestamp: String(data.timestampLabel ?? ''),
        error: Boolean(data.hasError),
        attachments: Array.isArray(data.attachments)
          ? (data.attachments as ChatAttachment[])
          : undefined,
      };
      return {
        msg,
        createdAtMs: toMillis(data.createdAt),
      };
    });

    rows.sort((a, b) => {
      if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
      return a.msg.id.localeCompare(b.msg.id);
    });

    return rows.map((r) => r.msg);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function persistChatMessage(params: {
  uid: string;
  chatId: string;
  title: string;
  isNewCloudChat: boolean;
  nextMessageCount: number;
  message: ChatMessage;
}): Promise<void> {
  const { uid, chatId, title, isNewCloudChat, nextMessageCount, message } = params;
  const chatRef = doc(db, 'users', uid, 'chats', chatId);
  const msgRef = doc(db, 'users', uid, 'chats', chatId, 'messages', message.id);
  const cleanTitle = title.trim().slice(0, 120) || 'New Chat';
  const cleanText = message.text.slice(0, 11900) || ' ';
  const cleanTimestamp = (message.timestamp || 'Now').slice(0, 32);

  const batch = writeBatch(db);

  if (isNewCloudChat) {
    batch.set(chatRef, {
      id: chatId,
      ownerId: uid,
      title: cleanTitle,
      archived: false,
      messageCount: nextMessageCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(chatRef, {
      title: cleanTitle,
      archived: false,
      messageCount: nextMessageCount,
      updatedAt: serverTimestamp(),
    });
  }

  const msgPayload: Record<string, unknown> = {
    id: message.id,
    ownerId: uid,
    chatId,
    role: message.role,
    text: cleanText,
    timestampLabel: cleanTimestamp,
    hasError: Boolean(message.error),
    createdAt: serverTimestamp(),
  };

  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    msgPayload.attachments = stripUndefinedDeep(message.attachments.slice(0, 4));
  }

  batch.set(msgRef, msgPayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/chats/${chatId}/messages/${message.id}`,
    );
  }
}

export async function setChatArchivedState(
  uid: string,
  chatId: string,
  archived: boolean,
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      archived,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatMessagesAndUpdateThread(params: {
  uid: string;
  chatId: string;
  messageIdsToDelete: string[];
  title: string;
  remainingCount: number;
}): Promise<void> {
  const { uid, chatId, messageIdsToDelete, title, remainingCount } = params;
  const path = `users/${uid}/chats/${chatId}`;
  try {
    const batch = writeBatch(db);
    for (const msgId of messageIdsToDelete) {
      batch.delete(doc(db, 'users', uid, 'chats', chatId, 'messages', msgId));
    }
    batch.update(doc(db, 'users', uid, 'chats', chatId), {
      title: title.trim().slice(0, 120) || 'New Chat',
      archived: false,
      messageCount: Math.max(0, remainingCount),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteChatThreadAndMessages(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    const msgsQuery = query(
      collection(db, 'users', uid, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      limit(200),
    );
    const snap = await getDocs(msgsQuery);

    const batch = writeBatch(db);
    for (const msgDoc of snap.docs) {
      batch.delete(msgDoc.ref);
    }
    batch.delete(doc(db, 'users', uid, 'chats', chatId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
