
'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function DeliverySignupPage() {
  const router = useRouter();

  return (
    <div className="relative flex min-h-screen w-full flex-col mx-auto max-w-md bg-background-light dark:bg-background-dark overflow-x-hidden pb-24 shadow-2xl">
      <div className="sticky top-0 z-50 flex items-center bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md p-4 pb-2 justify-between border-b border-gray-200 dark:border-white/10">
        <div
          onClick={() => router.back()}
          className="cursor-pointer text-gray-900 dark:text-white flex size-12 shrink-0 items-center justify-center hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors"
        >
          <span className="material-symbols-outlined text-[24px]">arrow_back_ios_new</span>
        </div>
        <h2 className="text-gray-900 dark:text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center pr-12 uppercase tracking-widest">
          Join the Fleet
        </h2>
      </div>
      <div className="flex w-full flex-row items-center justify-center gap-2 py-6 px-6">
        <div className="h-1 flex-1 rounded-full bg-primary shadow-[0_0_10px_rgba(242,13,13,0.5)]"></div>
        <div className="h-1 flex-1 rounded-full bg-gray-300 dark:bg-surface-dark"></div>
        <div className="h-1 flex-1 rounded-full bg-gray-300 dark:bg-surface-dark"></div>
      </div>
      <div className="px-5">
        <h2 className="text-gray-900 dark:text-white tracking-tight text-2xl font-bold leading-tight mb-1">
          Personal Details
        </h2>
        <p className="text-gray-500 dark:text-text-secondary text-sm mb-6 font-body">
          Let's get to know you better.
        </p>
        <div className="flex flex-col gap-5">
          <label className="flex flex-col w-full group">
            <p className="text-gray-700 dark:text-gray-300 text-xs font-bold uppercase tracking-wider mb-2 ml-1 group-focus-within:text-primary transition-colors">
              Full Name
            </p>
            <div className="relative">
              <input
                className="form-input flex w-full rounded-xl text-gray-900 dark:text-white focus:outline-0 focus:ring-0 border-0 bg-white dark:bg-surface-dark shadow-sm ring-1 ring-inset ring-gray-300 dark:ring-white/10 focus:ring-2 focus:ring-primary h-14 placeholder:text-gray-400 dark:placeholder:text-text-secondary/50 p-[15px] text-base font-normal leading-normal transition-all"
                placeholder="Enter your full name"
              />
              <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-text-secondary/50">
                person
              </span>
            </div>
          </label>
          <div className="flex gap-4">
            <label className="flex flex-col flex-1 group">
              <p className="text-gray-700 dark:text-gray-300 text-xs font-bold uppercase tracking-wider mb-2 ml-1 group-focus-within:text-primary transition-colors">
                Mobile
              </p>
              <div className="relative">
                <input
                  className="form-input flex w-full rounded-xl text-gray-900 dark:text-white focus:outline-0 focus:ring-0 border-0 bg-white dark:bg-surface-dark shadow-sm ring-1 ring-inset ring-gray-300 dark:ring-white/10 focus:ring-2 focus:ring-primary h-14 placeholder:text-gray-400 dark:placeholder:text-text-secondary/50 p-[15px] text-base font-normal leading-normal transition-all"
                  placeholder="+1..."
                  type="tel"
                />
              </div>
            </label>
            <label className="flex flex-col flex-1 group">
              <p className="text-gray-700 dark:text-gray-300 text-xs font-bold uppercase tracking-wider mb-2 ml-1 group-focus-within:text-primary transition-colors">
                City
              </p>
              <div className="relative">
                <input
                  className="form-input flex w-full rounded-xl text-gray-900 dark:text-white focus:outline-0 focus:ring-0 border-0 bg-white dark:bg-surface-dark shadow-sm ring-1 ring-inset ring-gray-300 dark:ring-white/10 focus:ring-2 focus:ring-primary h-14 placeholder:text-gray-400 dark:placeholder:text-text-secondary/50 p-[15px] text-base font-normal leading-normal transition-all"
                  placeholder="City"
                />
                <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-text-secondary/50 text-[20px]">
                  location_on
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>
      <div className="h-px w-full bg-gray-200 dark:bg-white/5 my-8"></div>
      <div className="px-5">
        <h2 className="text-gray-900 dark:text-white tracking-tight text-xl font-bold leading-tight mb-4 uppercase">
          Select Vehicle
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <label className="cursor-pointer relative group">
            <input defaultChecked className="peer sr-only" name="vehicle" type="radio" />
            <div className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-transparent bg-white dark:bg-surface-dark peer-checked:border-primary peer-checked:bg-primary/10 transition-all duration-300 shadow-sm hover:scale-[1.02]">
              <div className="h-10 w-10 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white mb-2 peer-checked:bg-primary peer-checked:text-white transition-colors">
                <span className="material-symbols-outlined">two_wheeler</span>
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide">
                Bike
              </span>
            </div>
            <div className="absolute top-2 right-2 opacity-0 peer-checked:opacity-100 text-primary transition-opacity">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </label>
          <label className="cursor-pointer relative group">
            <input className="peer sr-only" name="vehicle" type="radio" />
            <div className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-transparent bg-white dark:bg-surface-dark peer-checked:border-primary peer-checked:bg-primary/10 transition-all duration-300 shadow-sm hover:scale-[1.02]">
              <div className="h-10 w-10 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white mb-2 peer-checked:bg-primary peer-checked:text-white transition-colors">
                <span className="material-symbols-outlined">local_shipping</span>
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide">
                Truck
              </span>
            </div>
            <div className="absolute top-2 right-2 opacity-0 peer-checked:opacity-100 text-primary transition-opacity">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </label>
          <label className="cursor-pointer relative group">
            <input className="peer sr-only" name="vehicle" type="radio" />
            <div className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-transparent bg-white dark:bg-surface-dark peer-checked:border-primary peer-checked:bg-primary/10 transition-all duration-300 shadow-sm hover:scale-[1.02]">
              <div className="h-10 w-10 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white mb-2 peer-checked:bg-primary peer-checked:text-white transition-colors">
                <span className="material-symbols-outlined">airport_shuttle</span>
              </div>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide">
                Van
              </span>
            </div>
            <div className="absolute top-2 right-2 opacity-0 peer-checked:opacity-100 text-primary transition-opacity">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </label>
        </div>
      </div>
      <div className="h-px w-full bg-gray-200 dark:bg-white/5 my-8"></div>
      <div className="px-5 mb-8">
        <h2 className="text-gray-900 dark:text-white tracking-tight text-xl font-bold leading-tight mb-4 uppercase">
          Documents
        </h2>
        <div className="flex flex-col gap-4">
          <div className="relative flex items-center justify-between p-4 rounded-xl bg-white dark:bg-surface-dark border border-dashed border-gray-300 dark:border-white/20 hover:border-primary/50 transition-colors group cursor-pointer">
            <div className="flex items-center gap-4">
              <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined">badge</span>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-gray-900 dark:text-white">Driving License</span>
                <span className="text-xs text-gray-500 dark:text-text-secondary">
                  Front & Back side required
                </span>
              </div>
            </div>
            <button className="px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 text-xs font-medium text-gray-900 dark:text-white group-hover:bg-primary group-hover:text-white transition-all">
              Upload
            </button>
          </div>
          <div className="relative flex items-center justify-between p-4 rounded-xl bg-white dark:bg-surface-dark border border-dashed border-gray-300 dark:border-white/20 hover:border-primary/50 transition-colors group cursor-pointer">
            <div className="flex items-center gap-4">
              <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <span className="material-symbols-outlined">verified_user</span>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-gray-900 dark:text-white">Vehicle Insurance</span>
                <span className="text-xs text-gray-500 dark:text-text-secondary">Valid PDF or Image</span>
              </div>
            </div>
            <button className="px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 text-xs font-medium text-gray-900 dark:text-white group-hover:bg-primary group-hover:text-white transition-all">
              Upload
            </button>
          </div>
        </div>
      </div>
      <div className="fixed bottom-0 left-0 right-0 z-50 p-5 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-lg border-t border-gray-200 dark:border-white/10 mx-auto max-w-md">
        <label className="flex items-start gap-3 mb-4 cursor-pointer group">
          <input
            className="rounded border-gray-300 dark:border-white/20 text-primary focus:ring-primary bg-transparent mt-1"
            type="checkbox"
          />
          <p className="text-xs text-gray-500 dark:text-text-secondary leading-normal font-body">
            I agree to the{' '}
            <a className="text-gray-900 dark:text-white underline decoration-primary decoration-2 underline-offset-2" href="#">
              Terms of Service
            </a>{' '}
            and{' '}
            <a className="text-gray-900 dark:text-white underline decoration-primary decoration-2 underline-offset-2" href="#">
              Privacy Policy
            </a>{' '}
            of EATALYFT.
          </p>
        </label>
        <button className="w-full h-14 bg-primary hover:bg-red-600 active:scale-[0.98] transition-all rounded-xl flex items-center justify-center gap-2 shadow-[0_4px_14px_0_rgba(242,13,13,0.39)] group">
          <span className="text-white text-base font-bold uppercase tracking-widest">Register Now</span>
          <span className="material-symbols-outlined text-white transition-transform group-hover:translate-x-1">
            arrow_forward
          </span>
        </button>
        <div className="mt-4 text-center">
            <p className="text-xs text-gray-500 dark:text-text-secondary">
                Already have an account?{' '}
                <Link href="/signup/delivery/login" className="text-primary font-bold hover:underline">
                    Log in
                </Link>
            </p>
        </div>
      </div>
    </div>
  );
}
