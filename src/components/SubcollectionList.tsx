'use client';

import React from 'react';
import { useSubcollection } from '../hooks/use-subcollection';
import LoadingSpinner from './loading-spinner';

interface SubcollectionListProps {
  rootCollection: string;
  docId: string;
  subcollection: string;
  renderItem: (item: any) => React.ReactNode;
  emptyMessage?: string;
}

export const SubcollectionList: React.FC<SubcollectionListProps> = ({
  rootCollection,
  docId,
  subcollection,
  renderItem,
  emptyMessage = 'No records yet',
}) => {
  const { data, status, isEmpty } = useSubcollection({ rootCollection, docId, subcollection });

  if (status === 'loading' || status === 'idle') return <LoadingSpinner />;
  if (status === 'error') return <p>Failed to load data.</p>;

  return (
    <div>
      {isEmpty ? (
        <p className="text-center text-muted-foreground py-8">{emptyMessage}</p>
      ) : (
        <ul className="space-y-4">
          {data.map(item => (
            <li key={item.id}>{renderItem(item)}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
