import { onStartOver } from '../../app/session.ts';
import { useAlbum } from '../album/store.ts';
import { ALBUM_QUESTIONS } from '../album/questions.ts';
import { usePost } from '../post/store.ts';
import { POST_QUESTIONS } from '../post/questions.ts';
import { STORY_QUESTIONS } from '../story/questions.ts';
import { useStory } from '../story/store.ts';
import {
  cleanAnswers,
  cleanStyle,
  parseTemplate,
  TEMPLATE_KIND,
  TEMPLATE_VERSION,
  type MomentoTemplate,
} from './template.ts';

const QS = { post: POST_QUESTIONS, album: ALBUM_QUESTIONS, story: STORY_QUESTIONS };

/** Your current choices as a template (the chosen story option's style too). */
export function currentTemplate(name: string): MomentoTemplate {
  const story = useStory.getState();
  const chosen = story.variants.find((v) => v.id === story.selected) ?? story.variants[0];
  return {
    kind: TEMPLATE_KIND,
    version: TEMPLATE_VERSION,
    name: name.trim().slice(0, 60) || 'My Momento template',
    post: cleanAnswers(POST_QUESTIONS, usePost.getState().answers),
    album: cleanAnswers(ALBUM_QUESTIONS, useAlbum.getState().answers),
    story: {
      answers: cleanAnswers(STORY_QUESTIONS, story.answers),
      style: chosen ? cleanStyle(chosen.options) : undefined,
    },
  };
}

/** Use a template file: its answers become the wizard answers, and its story style applies to new stories. */
export async function loadTemplate(file: File): Promise<MomentoTemplate | null> {
  if (file.size > 100_000) return null;
  const t = parseTemplate(await file.text(), QS);
  if (!t) return null;
  if (t.post) usePost.setState((s) => ({ answers: { ...s.answers, ...t.post } }));
  if (t.album) useAlbum.setState((s) => ({ answers: { ...s.answers, ...t.album } }));
  if (t.story?.answers)
    useStory.setState((s) => ({ answers: { ...s.answers, ...t.story!.answers } }));
  useStory.setState({ style: t.story?.style ?? null });
  return t;
}

onStartOver(() => useStory.setState({ style: null }));
