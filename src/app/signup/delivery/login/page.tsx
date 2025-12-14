
'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function DeliveryLoginPage() {
    const router = useRouter();
    
    // In a real app, you'd use useState for form fields
    // For this static conversion, we'll keep it simple.

    return (
        <div className="bg-background-light dark:bg-background-dark font-display">
            <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden bg-background-light dark:bg-background-dark max-w-[480px] mx-auto shadow-2xl shadow-primary/20">
                <div className="relative w-full h-[260px]">
                    <div 
                        className="absolute inset-0 w-full h-full bg-center bg-no-repeat bg-cover" 
                        data-alt="Futuristic red and black abstract neon city lights with motion blur" 
                        style={{backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuBN7gJ6Bw_DGf1HgYPU255dyba_8sRP6m-f-k8OwmaC8HDaRECuZPwWYPNUZmpBVB453vINzfTtTdZH58PcEZd8QSzwKc3kJYpfafYj4P4hYPucAoAPxUJrEGKQJNzBRRrHg0C54YbbqC2VJDtbT089TIkM-xwATffWNwl6Wtaru0trty3NcY26SJMfMdkqMRFVQuGZ2tFJjTkTTLew6_BajU1ZA9VhyHASHY3YirPo3obFLUqPtu5bMGRJwS1xIgjGWBTZ6GZxVA")'}}
                    >
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-background-dark via-background-dark/60 to-transparent"></div>
                    <div className="absolute bottom-0 left-0 w-full p-6 flex flex-col items-center">
                        <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(242,13,13,0.5)]">
                            <span className="material-symbols-outlined text-white text-[40px]">rocket_launch</span>
                        </div>
                        <h2 className="text-white text-3xl font-bold tracking-widest uppercase drop-shadow-lg">Eatalyft</h2>
                    </div>
                </div>
                <div className="px-6 pt-6 pb-2 text-center">
                    <h1 className="text-white tracking-tight text-[32px] font-bold leading-tight">Delivery Portal</h1>
                    <p className="text-gray-400 text-base font-normal leading-normal pt-2">Enter your credentials to access the smart mobility network.</p>
                </div>
                <div className="px-6 py-4 flex flex-col gap-5">
                    <label className="flex flex-col flex-1">
                        <p className="text-white text-sm font-medium leading-normal pb-2 uppercase tracking-wide opacity-80">Email or Driver ID</p>
                        <div className="flex w-full flex-1 items-stretch rounded-lg bg-[#2f1616] border border-transparent focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all duration-200">
                            <input className="flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-l-lg text-white focus:outline-0 focus:ring-0 border-none bg-transparent h-14 placeholder:text-[#cb9090]/50 p-4 text-base font-normal leading-normal" placeholder="driver@eatalyft.com" />
                            <div className="text-[#cb9090] flex items-center justify-center pr-4 pl-2">
                                <span className="material-symbols-outlined">person</span>
                            </div>
                        </div>
                    </label>
                    <label className="flex flex-col flex-1">
                        <div className="flex justify-between items-center pb-2">
                            <p className="text-white text-sm font-medium leading-normal uppercase tracking-wide opacity-80">Password</p>
                        </div>
                        <div className="flex w-full flex-1 items-stretch rounded-lg bg-[#2f1616] border border-transparent focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all duration-200">
                            <input className="flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-l-lg text-white focus:outline-0 focus:ring-0 border-none bg-transparent h-14 placeholder:text-[#cb9090]/50 p-4 text-base font-normal leading-normal" placeholder="••••••••" type="password"/>
                            <div className="text-[#cb9090] flex items-center justify-center pr-4 pl-2 cursor-pointer hover:text-white transition-colors">
                                <span className="material-symbols-outlined">visibility</span>
                            </div>
                        </div>
                    </label>
                    <div className="flex justify-end -mt-2">
                        <a className="text-primary hover:text-red-400 text-sm font-medium transition-colors" href="#">Forgot Password?</a>
                    </div>
                    <button className="w-full h-14 bg-primary hover:bg-red-600 active:scale-[0.98] text-white font-bold text-lg rounded-lg shadow-[0_0_15px_rgba(242,13,13,0.4)] transition-all duration-200 flex items-center justify-center gap-2 mt-2">
                        LOG IN
                        <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                    </button>
                    <div className="relative py-4 flex items-center justify-center">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[#492222]"></div>
                        </div>
                        <div className="relative bg-background-dark px-4 text-sm text-[#cb9090] uppercase tracking-wide">Or connect with</div>
                    </div>
                    <button className="w-full h-14 border border-[#492222] bg-[#2f1616]/50 hover:bg-[#2f1616] text-white font-medium text-base rounded-lg transition-all duration-200 flex items-center justify-center gap-3">
                        <span className="material-symbols-outlined text-[#cb9090]">face</span>
                        Login with Face ID
                    </button>
                </div>
                <div className="mt-auto py-8 text-center">
                    <p className="text-[#cb9090] text-sm">
                        New to EATALYFT? 
                        <Link href="/signup/delivery" className="text-white font-bold hover:text-primary transition-colors ml-1 underline decoration-primary decoration-2 underline-offset-4">Join the fleet</Link>
                    </p>
                </div>
                <div className="h-5 bg-background-dark w-full"></div>
            </div>
        </div>
    );
}

