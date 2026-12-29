'use strict';
// Tap the visible goal first and select the way ratings are sourced second.
// Deliberately do not dispatch events against the hidden model binding.
module.exports=async function choose(p,key,home=false){
  const root=home?'#homeMatching ':'.ruleForm ';
  const group=key==='challenge'?'skill':key==='daily'?'even':key;
  if(!home&&['custom','random','legacy','legacySkill'].includes(group)&&!await p.locator('#goalMenu[open]').count())
    await p.locator('#goalMenu>summary').click();
  const pick=p.locator(root+(home?'[data-quick=':'[data-choice=')+group+']');
  if(await pick.getAttribute('aria-pressed')!=='true')await pick.click();
  if(['skill','even'].includes(group))await p.selectOption(home?'#homePref':'#ratingSource',key)
};
