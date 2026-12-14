
'use client';

import React, { useState } from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Input } from '@/components/ui/input';
import { Search, ChevronDown, FileQuestion, HelpCircle, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

type FAQ = {
  id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
};

export default function FAQPage() {
    const firestore = useFirestore();
    const [searchQuery, setSearchQuery] = useState('');

    const faqQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'faqs'), orderBy('order', 'asc'));
    }, [firestore]);

    const { data: faqs, isLoading } = useCollection<FAQ>(faqQuery);

    const categories = Array.from(new Set(faqs?.filter(f => f.id !== '_init').map(f => f.category) || []));

    const filteredFaqs = faqs?.filter(faq => {
        if (faq.id === '_init') return false;
        const search = searchQuery.toLowerCase();
        return faq.question.toLowerCase().includes(search) || faq.answer.toLowerCase().includes(search);
    }) || [];

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background">
            <SiteNav />
            <main className="flex-1 pt-32 pb-24">
                <div className="container mx-auto px-4 md:px-6">
                    {/* Hero Header */}
                    <div className="max-w-3xl mx-auto text-center mb-16">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase tracking-widest mb-6">
                            <HelpCircle size={14} /> Help Center
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tighter uppercase mb-6">Frequently Asked <br /> Questions</h1>
                        <p className="text-lg text-muted-foreground font-medium mb-10">Search our knowledge base for instant answers to your questions.</p>
                        
                        <div className="relative max-w-xl mx-auto group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input 
                                className="h-14 pl-12 rounded-2xl bg-secondary border-none shadow-sm text-base focus-visible:ring-primary/20" 
                                placeholder="How can we help you today?"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* FAQ Content */}
                    <div className="max-w-4xl mx-auto">
                        {categories.map(category => (
                            <section key={category} className="mb-12">
                                <h2 className="text-xl font-black uppercase tracking-tighter mb-6 pl-4 border-l-4 border-primary capitalize">{category}</h2>
                                <div className="space-y-4">
                                    <Accordion type="single" collapsible className="w-full">
                                        {filteredFaqs.filter(f => f.category === category).map((faq) => (
                                            <AccordionItem key={faq.id} value={faq.id} className="bg-card border rounded-2xl px-6 py-1 mb-4 last:mb-0 shadow-sm hover:shadow-md transition-all">
                                                <AccordionTrigger className="hover:no-underline text-left font-bold text-lg md:text-xl py-5 group">
                                                    {faq.question}
                                                </AccordionTrigger>
                                                <AccordionContent className="text-muted-foreground text-base leading-relaxed pb-6 pt-2">
                                                    {faq.answer}
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                </div>
                            </section>
                        ))}

                        {filteredFaqs.length === 0 && (
                            <div className="text-center py-24 bg-secondary/30 rounded-3xl border border-dashed">
                                <FileQuestion className="mx-auto size-16 text-muted-foreground opacity-20 mb-4" />
                                <h3 className="text-xl font-bold uppercase tracking-tighter">No results found</h3>
                                <p className="text-muted-foreground mt-2">Try adjusting your search terms or contact support.</p>
                            </div>
                        )}
                    </div>

                    {/* Support CTA */}
                    <div className="max-w-4xl mx-auto mt-24">
                        <div className="bg-primary rounded-3xl p-8 md:p-12 text-white overflow-hidden relative group">
                            <div className="absolute top-0 right-0 p-8 opacity-10 transform translate-x-1/4 -translate-y-1/4">
                                <MessageSquare size={200} />
                            </div>
                            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
                                <div className="text-center md:text-left">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter mb-2">Still have questions?</h3>
                                    <p className="text-white/80 font-medium">Our support team is available 24/7 to assist you.</p>
                                </div>
                                <Button size="lg" variant="secondary" className="bg-white text-primary hover:bg-white/90 rounded-xl px-10 h-14 font-black uppercase tracking-widest shadow-xl" asChild>
                                    <Link href="/contact">Contact Support</Link>
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
            <SiteFooter />
        </div>
    );
}
