import {
  collection,
  doc,
  getDocs,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isPartnerAdmin } from './partnerStorage';

export type PartnerClickChannel = 'whatsapp' | 'call' | 'website' | 'map';

export interface PartnerStatsRecord {
  listingId: string;
  whatsappClicks: number;
  callClicks: number;
  websiteClicks: number;
  mapClicks: number;
  totalClicks: number;
}

const CHANNEL_FIELD: Record<
  PartnerClickChannel,
  'whatsappClicks' | 'callClicks' | 'websiteClicks' | 'mapClicks'
> = {
  whatsapp: 'whatsappClicks',
  call: 'callClicks',
  website: 'websiteClicks',
  map: 'mapClicks',
};

export function recordPartnerClick(
  listingId: string | undefined,
  channel: PartnerClickChannel,
): void {
  if (!listingId || !auth.currentUser?.emailVerified) return;
  if (isPartnerAdmin(auth.currentUser.email)) return;

  const cleanId = listingId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) return;

  const field = CHANNEL_FIELD[channel];
  const ref = doc(db, 'partnerStats', cleanId);

  void updateDoc(ref, {
    [field]: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => {
    void setDoc(ref, {
      listingId: cleanId,
      whatsappClicks: channel === 'whatsapp' ? 1 : 0,
      callClicks: channel === 'call' ? 1 : 0,
      websiteClicks: channel === 'website' ? 1 : 0,
      mapClicks: channel === 'map' ? 1 : 0,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Analytics tracking must never disrupt student navigation
    });
  });
}

export async function loadAllPartnerStats(): Promise<Record<string, PartnerStatsRecord>> {
  const path = 'partnerStats';
  try {
    const snap = await getDocs(collection(db, 'partnerStats'));
    const map: Record<string, PartnerStatsRecord> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const whatsappClicks = Number(data.whatsappClicks) || 0;
      const callClicks = Number(data.callClicks) || 0;
      const websiteClicks = Number(data.websiteClicks) || 0;
      const mapClicks = Number(data.mapClicks) || 0;
      map[d.id] = {
        listingId: d.id,
        whatsappClicks,
        callClicks,
        websiteClicks,
        mapClicks,
        totalClicks: whatsappClicks + callClicks + websiteClicks + mapClicks,
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
