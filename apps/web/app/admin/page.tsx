'use client';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth';
import { PageHeader, Tabs } from '@/components/ui';
import { AuditTab, CompetitionsTab, FeedbackTab, LabImagesTab, LabsTab, LearningTab, OverviewTab, UsersTab } from '@/components/admin-tabs';

type Tab = 'overview' | 'users' | 'images' | 'labs' | 'competitions' | 'learning' | 'feedback' | 'audit';

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <RequireAuth role="ADMIN">
      <PageHeader kicker="root access" title="Admin Console">
        Kelola user & role, lab image, instance Docker aktif, kompetisi, konten learning, dan audit keamanan.
      </PageHeader>
      <div className="mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'overview', label: 'Overview' },
            { value: 'users', label: 'Users' },
            { value: 'images', label: 'Lab Images' },
            { value: 'labs', label: 'Lab Aktif' },
            { value: 'competitions', label: 'Kompetisi' },
            { value: 'learning', label: 'Learning' },
            { value: 'feedback', label: 'Feedback' },
            { value: 'audit', label: 'Audit Log' },
          ]}
        />
      </div>
      {tab === 'overview' && <OverviewTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'images' && <LabImagesTab />}
      {tab === 'labs' && <LabsTab />}
      {tab === 'competitions' && <CompetitionsTab />}
      {tab === 'learning' && <LearningTab />}
      {tab === 'feedback' && <FeedbackTab />}
      {tab === 'audit' && <AuditTab />}
    </RequireAuth>
  );
}
