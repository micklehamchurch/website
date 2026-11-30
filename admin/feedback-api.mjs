import {acquireAdminApiToken} from './auth-tokens.mjs';
import {createFeedbackClient,mountFeedback} from '../feedback-ui.mjs';
export function attachFeedbackApi(msal,getAccount){
 const api=createFeedbackClient({admin:true,getToken:async()=>{const account=getAccount();if(!account)throw Error('Please sign in to manage feedback.');return acquireAdminApiToken(msal,account);}});
 const path=new URL('../',window.location.href).pathname;
 window.churchFeedbackAdmin={mount:root=>mountFeedback(root,{api,admin:true,context:{title:'Website review',path,canonicalPath:path}})};
 window.dispatchEvent(new Event('admin-feedback-ready'));
}
