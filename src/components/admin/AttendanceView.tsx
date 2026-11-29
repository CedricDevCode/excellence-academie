import AdvancedView from './AdvancedView';

export default function AttendanceView() {
  return (
    <AdvancedView
      module="attendance"
      title="Présences"
      description="Pointage des étudiants par formation."
      columns={[
        { key: 'studentId', label: 'Étudiant', render: (r) => r.studentId?.slice(0, 8) || '—' },
        { key: 'courseId', label: 'Formation', render: (r) => r.courseId?.slice(0, 8) || '—' },
        { key: 'date', label: 'Date', render: (r) => new Date(r.date).toLocaleDateString('fr-FR') },
        { key: 'status', label: 'Statut', render: (r) => <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">{r.status}</span> },
        { key: 'note', label: 'Note' },
      ]}
      fields={[
        { name: 'studentId', label: 'Étudiant', type: 'student' },
        { name: 'courseId', label: 'Formation', type: 'course' },
        { name: 'date', label: 'Date', type: 'date' },
        { name: 'status', label: 'Statut', type: 'attendance' },
        { name: 'note', label: 'Note (optionnel)', type: 'textarea' },
      ]}
      searchKeys={['studentId', 'courseId', 'status']}
      defaultValues={{ status: 'PRESENT', date: new Date().toISOString().split('T')[0] }}
    />
  );
}
