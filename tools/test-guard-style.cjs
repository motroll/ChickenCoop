// Run with the same Creator TypeScript path as test-workshop.cjs.
const {assert,load}=require('./test-workshop.cjs');
const {GuardLayout}=load('./GuardStyle');
const layout=new GuardLayout();
const left={id:1,type:'fox',x:-40,y:20,level:5};
const right={id:2,type:'tesla',x:0,y:20,level:5};
const towers=[left,right];
// Overlapping stickers must be picked by proximity, independent of purchase order.
for(const order of [towers,[right,left]]) {
    assert.equal(layout.pick(order,-15,39),2);
    assert.equal(layout.pick(order,-25,39),1);
    assert.equal(layout.pick(order,0,4),2);
    assert.equal(layout.pick(order,90,40),null);
}
layout.refresh(towers);
const dense=layout.size(0);
towers.pop();layout.refresh(towers);
assert.ok(layout.size(0)>dense);
const max=layout.size(0);left.level=1;
assert.ok(layout.size(0)<max);
left.level=5;assert.equal(layout.size(0),max);
// Placement and rebuilding can both happen before the next render, including reuse of a tower ID.
const rebuilt=[{...left,x:200}];
assert.equal(layout.pick(rebuilt,-40,20),null);
assert.equal(layout.pick(rebuilt,200,40),1);
console.log('Guard layout: overlapping hits, base selection, sale, upgrades and ID reuse passed.');
