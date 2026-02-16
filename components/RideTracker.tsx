
import React, { useState, useEffect, useRef } from 'react';
import { Trip, PaymentType, LatLng } from '../types';
import { DB } from '../db';
import { Play, Square, MapPin, Navigation, Banknote, CreditCard, Loader2 } from 'lucide-react';

declare global {
  interface Window {
    google: any;
  }
}

const ACCRA_COORDS = { lat: 5.6037, lng: -0.1870 };

const RideTracker: React.FC = () => {
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [fare, setFare] = useState<string>('');
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>(PaymentType.CASH);
  const [distance, setDistance] = useState<number>(0);
  
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const pickupInputRef = useRef<HTMLInputElement>(null);
  const dropoffInputRef = useRef<HTMLInputElement>(null);
  const googleMap = useRef<any>(null);
  const directionsRenderer = useRef<any>(null);

  // Initialize Map and Autocomplete
  useEffect(() => {
    if (typeof window.google === 'undefined' || !mapRef.current) return;

    // Ghana Bounds
    const ghanaBounds = new window.google.maps.LatLngBounds(
      new window.google.maps.LatLng(4.7, -3.3), // Southwest
      new window.google.maps.LatLng(11.2, 1.2)  // Northeast
    );

    googleMap.current = new window.google.maps.Map(mapRef.current, {
      center: ACCRA_COORDS,
      zoom: 13,
      disableDefaultUI: true,
      styles: [
        { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] }
      ]
    });

    directionsRenderer.current = new window.google.maps.DirectionsRenderer({
      map: googleMap.current,
      suppressMarkers: false,
      polylineOptions: {
        strokeColor: "#16a34a",
        strokeWeight: 5
      }
    });

    const options = {
      componentRestrictions: { country: "gh" },
      fields: ["formatted_address", "geometry"],
      strictBounds: false,
    };

    if (pickupInputRef.current) {
      const pickupAuto = new window.google.maps.places.Autocomplete(pickupInputRef.current, options);
      pickupAuto.addListener("place_changed", () => {
        const place = pickupAuto.getPlace();
        if (place.formatted_address) {
          setPickup(place.formatted_address);
          calculateRoute();
        }
      });
    }

    if (dropoffInputRef.current) {
      const dropoffAuto = new window.google.maps.places.Autocomplete(dropoffInputRef.current, options);
      dropoffAuto.addListener("place_changed", () => {
        const place = dropoffAuto.getPlace();
        if (place.formatted_address) {
          setDropoff(place.formatted_address);
          calculateRoute();
        }
      });
    }
  }, []);

  const calculateRoute = () => {
    if (!pickup || !dropoff || !window.google) return;

    const directionsService = new window.google.maps.DirectionsService();
    directionsService.route(
      {
        origin: pickup,
        destination: dropoff,
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result: any, status: any) => {
        if (status === window.google.maps.DirectionsStatus.OK) {
          directionsRenderer.current.setDirections(result);
          const distInKm = result.routes[0].legs[0].distance.value / 1000;
          setDistance(parseFloat(distInKm.toFixed(2)));
        } else {
          console.error("Directions request failed due to " + status);
        }
      }
    );
  };

  const handleStart = () => {
    if (!pickup) {
      alert("Please select a pickup point first.");
      return;
    }
    const newTrip: Trip = {
      id: Math.random().toString(36).substr(2, 9),
      startTime: Date.now(),
      distance: distance,
      fare: 0,
      commission: 0,
      fuelCostEstimate: 0,
      pickupLocation: pickup,
      dropoffLocation: dropoff,
      paymentType: PaymentType.CASH,
      route: [],
      status: 'ACTIVE'
    };
    setActiveTrip(newTrip);
    timerRef.current = setInterval(() => {
      setElapsed(prev => prev + 1);
    }, 1000);
  };

  const handleEnd = () => {
    if (activeTrip) {
      if (!fare || parseFloat(fare) <= 0) {
        alert("Please enter the fare amount.");
        return;
      }
      
      const finishedTrip: Trip = {
        ...activeTrip,
        endTime: Date.now(),
        status: 'COMPLETED',
        fare: parseFloat(fare),
        paymentType,
        dropoffLocation: dropoff || 'Unspecified',
        commission: parseFloat(fare) * 0.20
      };
      
      DB.saveTrip(finishedTrip);
      if (timerRef.current) clearInterval(timerRef.current);
      setActiveTrip(null);
      setElapsed(0);
      setFare('');
      setPickup('');
      setDropoff('');
      setDistance(0);
      alert("Trip successfully logged!");
    }
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Map Section */}
      <div className="relative h-[35vh] w-full border-b bg-slate-200">
        <div ref={mapRef} className="h-full w-full" />
        <div className="absolute top-4 left-4 right-4 z-10 pointer-events-none">
          <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-full shadow-lg border border-white flex items-center space-x-2 w-fit mx-auto">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-[10px] font-bold text-slate-800 tracking-tight uppercase">Ghana GPS Engine Active</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!activeTrip ? (
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 space-y-4">
              <div className="space-y-3">
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-green-500"></div>
                  <input 
                    ref={pickupInputRef}
                    type="text" 
                    placeholder="Where are you picking up?"
                    className="w-full pl-10 pr-4 py-4 bg-slate-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-green-500 font-medium transition-all"
                    value={pickup}
                    onChange={(e) => setPickup(e.target.value)}
                  />
                </div>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500"></div>
                  <input 
                    ref={dropoffInputRef}
                    type="text" 
                    placeholder="Where are they going? (Optional)"
                    className="w-full pl-10 pr-4 py-4 bg-slate-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-green-500 font-medium transition-all"
                    value={dropoff}
                    onChange={(e) => setDropoff(e.target.value)}
                  />
                </div>
              </div>
              
              {distance > 0 && (
                <div className="flex items-center justify-between px-2 pt-2 border-t border-slate-50">
                   <div className="flex items-center space-x-2 text-slate-500">
                     <Navigation size={14} />
                     <span className="text-xs font-bold uppercase tracking-wider">Est. Distance</span>
                   </div>
                   <span className="font-bold text-green-600">{distance} KM</span>
                </div>
              )}
            </div>

            <button 
              onClick={handleStart}
              disabled={!pickup}
              className={`w-full py-6 rounded-3xl flex items-center justify-center space-x-3 shadow-xl transition-all active:scale-95 ${!pickup ? 'bg-slate-300' : 'bg-green-600 hover:bg-green-700'} text-white`}
            >
              <div className="bg-white/20 p-3 rounded-full">
                <Play fill="white" size={24} />
              </div>
              <span className="text-2xl font-black uppercase tracking-widest">Start Ride</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-900 text-white p-6 rounded-3xl space-y-6 shadow-2xl relative overflow-hidden">
              <div className="flex justify-between items-start relative z-10">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mb-1">Trip Timer</p>
                  <p className="text-5xl font-black font-mono tracking-tight">{formatTime(elapsed)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mb-1">Distance (KM)</p>
                  <p className="text-3xl font-black text-green-400">{distance}</p>
                </div>
              </div>

              <div className="space-y-2 relative z-10 border-t border-white/10 pt-4">
                <div className="flex items-center space-x-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                  <p className="text-xs font-medium text-slate-300 truncate">{activeTrip.pickupLocation}</p>
                </div>
                {dropoff && (
                  <div className="flex items-center space-x-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                    <p className="text-xs font-medium text-slate-300 truncate">{dropoff}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-lg space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Final Fare (GHS)</label>
                <div className="relative">
                  <span className="absolute left-5 top-1/2 -translate-y-1/2 font-black text-slate-300 text-2xl">₵</span>
                  <input 
                    type="number" 
                    placeholder="0.00"
                    className="w-full pl-12 pr-6 py-5 bg-slate-50 border-2 border-slate-50 rounded-2xl text-3xl font-black focus:outline-none focus:border-green-500 focus:bg-white transition-all"
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => setPaymentType(PaymentType.CASH)}
                  className={`flex items-center justify-center space-x-2 py-5 rounded-2xl border-2 transition-all ${paymentType === PaymentType.CASH ? 'border-green-600 bg-green-50 text-green-700 shadow-inner' : 'border-slate-100 bg-slate-50 text-slate-400'}`}
                >
                  <Banknote size={24} />
                  <span className="font-bold">Cash</span>
                </button>
                <button 
                  onClick={() => setPaymentType(PaymentType.CARD)}
                  className={`flex items-center justify-center space-x-2 py-5 rounded-2xl border-2 transition-all ${paymentType === PaymentType.CARD ? 'border-green-600 bg-green-50 text-green-700 shadow-inner' : 'border-slate-100 bg-slate-50 text-slate-400'}`}
                >
                  <CreditCard size={24} />
                  <span className="font-bold">Card</span>
                </button>
              </div>

              <button 
                onClick={handleEnd}
                className="w-full bg-slate-900 text-white py-6 rounded-3xl flex items-center justify-center space-x-3 shadow-xl transition-all active:scale-95"
              >
                <Square size={20} fill="white" />
                <span className="text-xl font-black uppercase tracking-widest">Finish Ride</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RideTracker;
