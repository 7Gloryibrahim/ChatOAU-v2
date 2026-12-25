import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type CampusPostType = 'lost' | 'found' | 'roommate';
export type CampusPostStatus = 'pending' | 'approved' | 'rejected';
export type CampusPostGenderPref = 'any' | 'male' | 'female';

export interface CampusPostRecord {
  id: string;
  ownerId: string;
  authorName: string;
  type: CampusPostType;
  title: string;
  details: string;
  area: string;
  contactPhone: string;
  budget?: string;
  genderPref?: CampusPostGenderPref;
  status: CampusPostStatus;
  createdAtLabel: string;
}

function makePostId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `cpost_${rand}`;
}

function formatCreatedAt(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
    });
  }
  return 'Just now';
}

function mapDocToPost(id: string, data: Record<string, unknown>): CampusPostRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    authorName: String(data.authorName ?? 'OAU Student'),
    type:
      data.type === 'lost' || data.type === 'found' || data.type === 'roommate'
        ? data.type
        : 'lost',
    title: String(data.title ?? ''),
    details: String(data.details ?? ''),
    area: String(data.area ?? ''),
    contactPhone: String(data.contactPhone ?? ''),
    budget: typeof data.budget === 'string' && data.budget.trim() ? data.budget.trim() : undefined,
    genderPref:
      data.genderPref === 'male' || data.genderPref === 'female' || data.genderPref === 'any'
        ? data.genderPref
        : undefined,
    status:
      data.status === 'approved' || data.status === 'rejected' ? data.status : 'pending',
    createdAtLabel: formatCreatedAt(data.createdAt),
  };
}

export async function loadApprovedCampusPosts(): Promise<CampusPostRecord[]> {
  const path = 'campusPosts';
  try {
    const q = query(
      collection(db, 'campusPosts'),
      where('status', '==', 'approved'),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToPost(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadMyCampusPosts(uid: string): Promise<CampusPostRecord[]> {
  const path = 'campusPosts';
  try {
    const q = query(
      collection(db, 'campusPosts'),
      where('ownerId', '==', uid),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToPost(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllCampusPostsAdmin(): Promise<CampusPostRecord[]> {
  const path = 'campusPosts';
  try {
    const q = query(collection(db, 'campusPosts'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToPost(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitCampusPost(input: {
  uid: string;
  authorName: string;
  type: CampusPostType;
  title: string;
  details: string;
  area: string;
  contactPhone: string;
  budget?: string;
  genderPref?: CampusPostGenderPref;
}): Promise<CampusPostRecord> {
  const postId = makePostId();
  const path = `campusPosts/${postId}`;
  const cleanAuthor = input.authorName.trim().slice(0, 60) || 'OAU Student';
  const cleanTitle = input.title.trim().slice(0, 90);
  const cleanDetails = input.details.trim().slice(0, 500);
  const cleanArea = input.area.trim().slice(0, 60);
  const cleanPhone = input.contactPhone.trim().slice(0, 30);
  const cleanBudget = input.type === 'roommate' ? (input.budget ?? '').trim().slice(0, 40) : '';
  const cleanGender = input.type === 'roommate' ? input.genderPref : undefined;

  const payload: Record<string, unknown> = {
    id: postId,
    ownerId: input.uid,
    authorName: cleanAuthor,
    type: input.type,
    title: cleanTitle,
    details: cleanDetails,
    area: cleanArea,
    contactPhone: cleanPhone,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanBudget) payload.budget = cleanBudget;
  if (cleanGender) payload.genderPref = cleanGender;

  try {
    await setDoc(doc(db, 'campusPosts', postId), payload);
    return {
      id: postId,
      ownerId: input.uid,
      authorName: cleanAuthor,
      type: input.type,
      title: cleanTitle,
      details: cleanDetails,
      area: cleanArea,
      contactPhone: cleanPhone,
      budget: cleanBudget || undefined,
      genderPref: cleanGender,
      status: 'pending',
      createdAtLabel: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCampusPostStatus(
  postId: string,
  status: CampusPostStatus,
): Promise<void> {
  const path = `campusPosts/${postId}`;
  try {
    await updateDoc(doc(db, 'campusPosts', postId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCampusPost(postId: string): Promise<void> {
  const path = `campusPosts/${postId}`;
  try {
    await deleteDoc(doc(db, 'campusPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
