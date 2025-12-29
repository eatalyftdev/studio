
'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Trash } from 'lucide-react';
import React from 'react';

const weightTierSchema = z.object({
  minWeight: z.coerce.number().min(0),
  maxWeight: z.coerce.number().min(0),
  baseFare: z.coerce.number().min(0),
  baseKm: z.coerce.number().min(0),
});

const parcelSettingsSchema = z.object({
  perKmCost: z.coerce.number().min(0, "Per KM cost is required."),
  weightTiers: z.array(weightTierSchema),
});

type ParcelSettingsFormValue = z.infer<typeof parcelSettingsSchema>;

export default function ParcelSettingsPage() {
  const { toast } = useToast();
  const isLoading = false; // Data fetching disabled.
  const parcelSettings: ParcelSettingsFormValue = { // Mocked data
    perKmCost: 500,
    weightTiers: [
        { minWeight: 0.5, maxWeight: 5, baseFare: 1000, baseKm: 10 },
        { minWeight: 6, maxWeight: 12, baseFare: 1600, baseKm: 9 },
        { minWeight: 13, maxWeight: 20, baseFare: 2000, baseKm: 10 },
    ]
  };

  const form = useForm<ParcelSettingsFormValue>({
    resolver: zodResolver(parcelSettingsSchema),
    values: parcelSettings,
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "weightTiers"
  });

  const onSubmit = (data: ParcelSettingsFormValue) => {
    toast({ title: "Action Disabled", description: "Parcel settings updates are currently disabled." });
  };

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">Parcel Delivery Settings</h2>
      
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Fare Configuration</CardTitle>
              <CardDescription>Set the pricing rules for parcel deliveries.</CardDescription>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="perKmCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cost Per Extra Kilometer</FormLabel>
                    <FormControl><Input type="number" placeholder="e.g. 500" {...field} /></FormControl>
                    <FormDescription>The amount (in ₣) to charge for each kilometer beyond a tier's base distance.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
                <CardTitle>Weight & Pricing Tiers</CardTitle>
                <CardDescription>Define the weight brackets and their base pricing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-2 md:grid-cols-5 gap-4 items-end p-4 border rounded-lg relative">
                        <FormField control={form.control} name={`weightTiers.${index}.minWeight`} render={({ field }) => (
                            <FormItem><FormLabel>Min Weight (kg)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )}/>
                         <FormField control={form.control} name={`weightTiers.${index}.maxWeight`} render={({ field }) => (
                            <FormItem><FormLabel>Max Weight (kg)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )}/>
                        <FormField control={form.control} name={`weightTiers.${index}.baseFare`} render={({ field }) => (
                            <FormItem><FormLabel>Base Fare (₣)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )}/>
                         <FormField control={form.control} name={`weightTiers.${index}.baseKm`} render={({ field }) => (
                            <FormItem><FormLabel>Base KM</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )}/>
                        <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash className="h-4 w-4"/></Button>
                    </div>
                ))}
                <Button type="button" variant="outline" onClick={() => append({ minWeight: 0, maxWeight: 0, baseFare: 0, baseKm: 0 })}>
                    Add New Tier
                </Button>
            </CardContent>
          </Card>
          
          <Button type="submit" disabled={form.formState.isSubmitting}>
            Save Parcel Settings
          </Button>
        </form>
      </Form>
    </div>
  );
}
