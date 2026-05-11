import { useState, useEffect } from 'react';
import * as Location from 'expo-location';
import { ref, onValue, set } from 'firebase/database';
import { database } from '../services/firebase';

export interface MarkerData {
  uid: string;
  latitude: number;
  longitude: number;
  timestamp: number;
}

export const useGeoSync = (uid: string) => {
  const [markers, setMarkers] = useState<MarkerData[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let locationSubscription: Location.LocationSubscription | null = null;
    let isMounted = true;

    const startWatching = async () => {
      try {
        const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
        if (fgStatus !== 'granted') {
          if (isMounted) setErrorMsg('Permission to access foreground location was denied');
          return;
        }

        const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
        if (bgStatus !== 'granted') {
          console.warn('Permission to access background location was denied');
          // We can still continue with just foreground permission, though background is ideal
        }

        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          (location) => {
            if (!uid) return;
            const userRef = ref(database, `users/${uid}`);
            set(userRef, {
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,
              timestamp: location.timestamp,
            });
          }
        );

        if (isMounted) {
          locationSubscription = sub;
        } else {
          sub.remove();
        }
      } catch (err: any) {
        if (isMounted) setErrorMsg(err.message || 'Failed to start location watching');
      }
    };

    startWatching();

    return () => {
      isMounted = false;
      if (locationSubscription) {
        locationSubscription.remove();
      }
    };
  }, [uid]);

  useEffect(() => {
    const usersRef = ref(database, 'users/');
    const unsubscribe = onValue(usersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const activeMarkers = Object.entries(data).map(([key, value]: [string, any]) => ({
          uid: key,
          latitude: value.latitude,
          longitude: value.longitude,
          timestamp: value.timestamp,
        }));
        setMarkers(activeMarkers);
      } else {
        setMarkers([]);
      }
    });

    return () => unsubscribe();
  }, []);

  return { markers, errorMsg };
};
