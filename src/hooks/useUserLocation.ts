import { useCallback, useEffect, useMemo, useState } from 'react';
import { findNearestCampusLocation, type CampusLocation } from '../data/oauCampusData';

export interface UserCoordinates {
  lat: number;
  lng: number;
  accuracy: number;
}

export type GpsStatus = 'idle' | 'locating' | 'active' | 'denied' | 'unavailable' | 'error';

export function useUserLocation() {
  const [coords, setCoords] = useState<UserCoordinates | null>(null);
  const [status, setStatus] = useState<GpsStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('GPS location is not supported by this browser.');
      return;
    }

    setStatus('locating');
    setErrorMessage(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setStatus('active');
        setErrorMessage(null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
          setErrorMessage('Location permission denied. Enable location access in your browser settings.');
        } else if (err.code === err.TIMEOUT) {
          setStatus('error');
          setErrorMessage('GPS timed out. Move to an open area or tap GPS again.');
        } else {
          setStatus('error');
          setErrorMessage('Unable to detect your GPS location right now.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  }, []);

  const clearLocation = useCallback(() => {
    setCoords(null);
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  // Automatically read GPS if permission was already granted by the user
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (!cancelled && perm.state === 'granted') {
          requestLocation();
        }
      })
      .catch(() => {
        // Ignore browsers without permissions query support
      });
    return () => {
      cancelled = true;
    };
  }, [requestLocation]);

  const nearest: { location: CampusLocation; distanceMeters: number } | null = useMemo(() => {
    if (!coords) return null;
    return findNearestCampusLocation(coords.lat, coords.lng);
  }, [coords]);

  return {
    coords,
    status,
    errorMessage,
    nearest,
    requestLocation,
    clearLocation,
  };
}
