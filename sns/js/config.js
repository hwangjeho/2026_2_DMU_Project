/*
 * 앱 설정
 *
 * Supabase 연결 방법
 *   1) https://supabase.com 에서 프로젝트를 만든다
 *   2) SQL Editor에서 supabase/schema.sql 을 실행한다
 *   3) 대시보드의 [Connect] 버튼(또는 Project Settings → API Keys)에서
 *      Project URL 과 Publishable key(예전 이름: anon public key)를 복사해 아래에 붙여넣는다
 *
 * Publishable key는 브라우저에 공개돼도 되는 키입니다. 데이터 보호는 schema.sql의 RLS 정책이 맡습니다.
 * secret key / service_role key 는 절대 여기에 넣지 마세요.
 *
 * 두 값을 비워 두면 "데모 모드"로 실행됩니다. (데이터가 이 브라우저 localStorage에만 저장)
 */
const CONFIG = {
  APP_NAME: 'TalkTop',
  SUPABASE_URL: 'https://yccuexkvulyzpgzgvalf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_BjASt2DMR4MgFV-b2KqIuw_19eMSb51',
};
