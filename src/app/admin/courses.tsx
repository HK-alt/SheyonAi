import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';

const SUBJECTS = [
  'math',
  'physics',
  'chemistry',
  'biology',
  'english',
  'history',
  'geography',
  'dzongkha',
  'coding',
  'general',
];

type Course = {
  id: string;
  subject: string;
  title: string;
  description: string;
  published: boolean;
  sort_order: number;
  lesson_count: number;
  quiz_count: number;
};

type Lesson = {
  id: string;
  course_id: string;
  title: string;
  body: string;
  document_id: string | null;
  sort_order: number;
};

type Quiz = {
  id: string;
  course_id: string;
  lesson_id: string | null;
  title: string;
  question_count: number;
};

type Question = {
  id: string;
  quiz_id: string;
  prompt: string;
  choices: string[];
  correct_index: number;
  sort_order: number;
};

export default function AdminCoursesScreen() {
  const theme = useTheme();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('general');
  const [description, setDescription] = useState('');
  const [published, setPublished] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonBody, setLessonBody] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizId, setQuizId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qPrompt, setQPrompt] = useState('');
  const [qChoices, setQChoices] = useState('A, B, C, D');
  const [qCorrect, setQCorrect] = useState('0');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_courses');
      if (error) throw error;
      setCourses((data as unknown as Course[]) ?? []);
    } catch (e: unknown) {
      adminNotify('Courses', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveCourse() {
    if (!title.trim()) {
      adminNotify('Courses', 'Title is required');
      return;
    }
    const { error } = await supabase.rpc('admin_upsert_course', {
      p_id: editingId,
      p_subject: subject,
      p_title: title,
      p_description: description,
      p_published: published,
    });
    if (error) {
      adminNotify('Save failed', error.message);
      return;
    }
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPublished(false);
    await load();
  }

  async function openCourse(course: Course) {
    setSelected(course);
    const [l, q] = await Promise.all([
      supabase.rpc('admin_list_lessons', { p_course_id: course.id }),
      supabase.rpc('admin_list_quizzes', { p_course_id: course.id }),
    ]);
    setLessons((l.data ?? []) as Lesson[]);
    setQuizzes((q.data as unknown as Quiz[]) ?? []);
    setQuizId(null);
    setQuestions([]);
  }

  async function addLesson() {
    if (!selected || !lessonTitle.trim()) return;
    const { error } = await supabase.rpc('admin_upsert_lesson', {
      p_course_id: selected.id,
      p_title: lessonTitle,
      p_body: lessonBody,
    });
    if (error) {
      adminNotify('Lesson', error.message);
      return;
    }
    setLessonTitle('');
    setLessonBody('');
    await openCourse(selected);
    await load();
  }

  async function addQuiz() {
    if (!selected || !quizTitle.trim()) return;
    const { error } = await supabase.rpc('admin_upsert_quiz', {
      p_course_id: selected.id,
      p_title: quizTitle,
    });
    if (error) {
      adminNotify('Quiz', error.message);
      return;
    }
    setQuizTitle('');
    await openCourse(selected);
    await load();
  }

  async function openQuiz(id: string) {
    setQuizId(id);
    const { data } = await supabase.rpc('admin_list_quiz_questions', { p_quiz_id: id });
    setQuestions((data ?? []) as Question[]);
  }

  async function addQuestion() {
    if (!quizId || !qPrompt.trim()) return;
    const choices = qChoices.split(',').map((s) => s.trim()).filter(Boolean);
    const { error } = await supabase.rpc('admin_upsert_quiz_question', {
      p_quiz_id: quizId,
      p_prompt: qPrompt,
      p_choices: choices,
      p_correct_index: Number(qCorrect) || 0,
    });
    if (error) {
      adminNotify('Question', error.message);
      return;
    }
    setQPrompt('');
    await openQuiz(quizId);
  }

  const kpis = useMemo(() => ({
    total: courses.length,
    published: courses.filter((c) => c.published).length,
    totalLessons: courses.reduce((s, c) => s + c.lesson_count, 0),
    totalQuizzes: courses.reduce((s, c) => s + c.quiz_count, 0),
  }), [courses]);

  return (
    <AdminPage
      title="Course Management"
      subtitle="Manage subjects, lessons, quizzes and learning materials"
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load()}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
          <AdminHeaderAction
            label="Materials"
            onPress={() => router.push('/admin/content' as any)}
            symbol={{ ios: 'doc.fill', android: 'description', web: 'description' }}
            primary
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
      <ScrollView contentContainerStyle={styles.body}>
        {/* KPI strip */}
        <View style={styles.kpiGrid}>
          <StatsCard
            label="Total"
            value={kpis.total}
            sub="All courses"
            accent={theme.accent}
            symbol={{ ios: 'graduationcap.fill', android: 'school', web: 'school' }}
            delayMs={0}
          />
          <StatsCard
            label="Published"
            value={kpis.published}
            sub="Live courses"
            accent={theme.success}
            symbol={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
            delayMs={40}
          />
          <StatsCard
            label="Lessons"
            value={kpis.totalLessons}
            sub="Total lessons"
            accent={theme.sidebarAccent}
            symbol={{ ios: 'book.fill', android: 'menu_book', web: 'menu_book' }}
            delayMs={80}
          />
          <StatsCard
            label="Quizzes"
            value={kpis.totalQuizzes}
            sub="Total quizzes"
            accent={theme.warning}
            symbol={{ ios: 'list.clipboard.fill', android: 'assignment', web: 'assignment' }}
            delayMs={120}
          />
        </View>

        <ThemedText style={styles.section} themeColor="textSecondary">
          {editingId ? 'EDIT COURSE' : 'NEW COURSE'}
        </ThemedText>
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Course title"
          value={title}
          onChangeText={setTitle}
          placeholderTextColor={theme.textSecondary}
        />
        <View style={styles.filters}>
          {SUBJECTS.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSubject(s)}
              style={[
                styles.chip,
                {
                  borderColor: subject === s ? theme.accent : theme.headerBorder,
                  backgroundColor: subject === s ? theme.accentMuted : theme.composerBackground,
                },
              ]}>
              <ThemedText style={styles.chipText}>{s}</ThemedText>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={[styles.input, styles.textarea, field(theme)]}
          placeholder="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholderTextColor={theme.textSecondary}
        />
        <View style={styles.switchRow}>
          <ThemedText>Published</ThemedText>
          <Switch value={published} onValueChange={setPublished} trackColor={{ true: theme.accent }} />
        </View>
        <Pressable onPress={() => void saveCourse()} style={[styles.primary, { backgroundColor: theme.accent }]}>
          <ThemedText style={styles.primaryText}>{editingId ? 'Update course' : 'Create course'}</ThemedText>
        </Pressable>

        <ThemedText style={styles.section} themeColor="textSecondary">
          COURSES
        </ThemedText>
        {loading ? <ActivityIndicator /> : courses.map((c) => (
          <View
            key={c.id}
            style={[styles.card, { borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}>
            <ThemedText style={styles.cardTitle}>{c.title}</ThemedText>
            <ThemedText style={styles.meta} themeColor="textSecondary">
              {c.subject} · {c.lesson_count} lessons · {c.quiz_count} quizzes · {c.published ? 'live' : 'draft'}
            </ThemedText>
            <View style={styles.cardActions}>
              <Pressable onPress={() => void openCourse(c)}>
                <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Open</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setEditingId(c.id);
                  setTitle(c.title);
                  setSubject(c.subject);
                  setDescription(c.description);
                  setPublished(c.published);
                }}>
                <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Edit</ThemedText>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await supabase.rpc('admin_delete_course', { p_id: c.id });
                  if (selected?.id === c.id) setSelected(null);
                  await load();
                }}>
                <ThemedText style={{ color: theme.danger, fontWeight: '600' }}>Delete</ThemedText>
              </Pressable>
            </View>
          </View>
        ))}

        {selected ? (
          <>
            <ThemedText style={styles.section} themeColor="textSecondary">
              LESSONS · {selected.title.toUpperCase()}
            </ThemedText>
            <TextInput
              style={[styles.input, field(theme)]}
              placeholder="Lesson title"
              value={lessonTitle}
              onChangeText={setLessonTitle}
              placeholderTextColor={theme.textSecondary}
            />
            <TextInput
              style={[styles.input, styles.textarea, field(theme)]}
              placeholder="Lesson body"
              value={lessonBody}
              onChangeText={setLessonBody}
              multiline
              placeholderTextColor={theme.textSecondary}
            />
            <Pressable onPress={() => void addLesson()} style={[styles.secondary, { borderColor: theme.headerBorder }]}>
              <ThemedText>Add lesson</ThemedText>
            </Pressable>
            {lessons.map((l) => (
              <View key={l.id} style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                <ThemedText style={{ flex: 1, fontWeight: '600' }}>{l.title}</ThemedText>
                <Pressable onPress={() => void supabase.rpc('admin_delete_lesson', { p_id: l.id }).then(() => openCourse(selected))}>
                  <ThemedText style={{ color: theme.danger, fontWeight: '600', fontSize: 12 }}>Delete</ThemedText>
                </Pressable>
              </View>
            ))}

            <ThemedText style={styles.section} themeColor="textSecondary">
              QUIZZES
            </ThemedText>
            <TextInput
              style={[styles.input, field(theme)]}
              placeholder="Quiz title"
              value={quizTitle}
              onChangeText={setQuizTitle}
              placeholderTextColor={theme.textSecondary}
            />
            <Pressable onPress={() => void addQuiz()} style={[styles.secondary, { borderColor: theme.headerBorder }]}>
              <ThemedText>Add quiz</ThemedText>
            </Pressable>
            {quizzes.map((q) => (
              <Pressable key={q.id} onPress={() => void openQuiz(q.id)} style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                <ThemedText style={{ flex: 1, fontWeight: '600' }}>
                  {q.title} · {q.question_count} questions
                </ThemedText>
              </Pressable>
            ))}

            {quizId ? (
              <>
                <ThemedText style={styles.section} themeColor="textSecondary">
                  QUESTIONS
                </ThemedText>
                <TextInput
                  style={[styles.input, field(theme)]}
                  placeholder="Prompt"
                  value={qPrompt}
                  onChangeText={setQPrompt}
                  placeholderTextColor={theme.textSecondary}
                />
                <TextInput
                  style={[styles.input, field(theme)]}
                  placeholder="Choices, comma separated"
                  value={qChoices}
                  onChangeText={setQChoices}
                  placeholderTextColor={theme.textSecondary}
                />
                <TextInput
                  style={[styles.input, field(theme)]}
                  placeholder="Correct index (0-based)"
                  value={qCorrect}
                  onChangeText={setQCorrect}
                  keyboardType="number-pad"
                  placeholderTextColor={theme.textSecondary}
                />
                <Pressable onPress={() => void addQuestion()} style={[styles.secondary, { borderColor: theme.headerBorder }]}>
                  <ThemedText>Add question</ThemedText>
                </Pressable>
                {questions.map((q) => (
                  <View key={q.id} style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                    <ThemedText style={{ flex: 1 }}>{q.prompt}</ThemedText>
                    <Pressable onPress={() => void supabase.rpc('admin_delete_quiz_question', { p_id: q.id }).then(() => openQuiz(quizId))}>
                      <ThemedText style={{ color: theme.danger, fontWeight: '600', fontSize: 12 }}>Delete</ThemedText>
                    </Pressable>
                  </View>
                ))}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

function field(theme: { text: string; headerBorder: string; composerBackground: string }) {
  return { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground };
}

const styles = StyleSheet.create({
  body: {
    paddingTop: 12,
    paddingBottom: 48,
    gap: 10,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  section: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, marginTop: 12 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textarea: { minHeight: 72, textAlignVertical: 'top' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  primary: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: {
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  card: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  cardActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
});
