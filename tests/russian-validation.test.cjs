const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(){
 const events=new Map(),c={document:{addEventListener:(type,fn)=>events.set(type,fn)}};
 vm.createContext(c);
 const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
 vm.runInContext(app.slice(0,app.indexOf('function initTabs()')),c);
 vm.runInContext('initRussianFormValidation()',c);
 return {events,c};
}
test('all form constraints have Russian messages, including dynamically added controls',()=>{
 const {events}=fixture();
 const cases=[['valueMissing','Заполни'],['badInput','Введи число'],['rangeUnderflow','не меньше 1'],['rangeOverflow','не больше 100'],['stepMismatch','целое число'],['typeMismatch','электронной почты'],['patternMismatch','формат'],['tooShort','не менее 3'],['tooLong','не более 20']];
 for(const [flag,text] of cases){
  const control={validity:{[flag]:true},min:'1',max:'100',step:'1',type:'email',minLength:3,maxLength:20,setCustomValidity(s){this.message=s;}};
  events.get('invalid')({target:control});assert.ok(control.message.includes(text),control.message);
  events.get('input')({target:control});assert.equal(control.message,'');
  events.get('invalid')({target:control});events.get('change')({target:control});assert.equal(control.message,'');
 }
});
test('form reset clears custom errors and service failures do not expose English',()=>{
 const {events,c}=fixture();let message='ошибка';
 events.get('reset')({target:{elements:[{setCustomValidity(s){message=s;}},{}]}});assert.equal(message,'');
 for(const message of ['Failed to fetch','Unauthorized','Forbidden','Unexpected token <']){
  c.error={message};assert.match(vm.runInContext('userErrorText(error)',c),/[А-Яа-я]/);
 }
 c.error={message:'Неверный пароль.'};assert.equal(vm.runInContext('userErrorText(error)',c),'Неверный пароль.');
});
